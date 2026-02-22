from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import shutil
import subprocess
import tempfile
from datetime import datetime, timedelta
from json import JSONDecodeError
from pathlib import Path
from typing import Any
from uuid import NAMESPACE_URL, uuid5

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException
from werkzeug.utils import secure_filename
from telegram_alert import (
    send_test_telegram_alert_async,
    telegram_credentials_configured,
    trigger_telegram_alert,
)


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("cleanspot-backend")
load_dotenv()

app = Flask(__name__)
CORS(app)

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DEFAULT_YOLO_DIR = BASE_DIR.parents[1] / "yolov5"

LOG_FILE = Path(os.getenv("CLEANSPOT_LOG_FILE", DEFAULT_YOLO_DIR / "detections_log.json"))
YOLO_DIR = Path(os.getenv("CLEANSPOT_YOLO_DIR", DEFAULT_YOLO_DIR))
YOLO_DETECT_SCRIPT = Path(os.getenv("CLEANSPOT_YOLO_SCRIPT", YOLO_DIR / "detect.py"))
YOLO_PYTHON_BIN = os.getenv("CLEANSPOT_PYTHON_BIN", "python")
UPLOAD_DIR = Path(os.getenv("CLEANSPOT_UPLOAD_DIR", PROJECT_ROOT / "tmp_uploads"))
MAX_UPLOAD_MB = int(os.getenv("CLEANSPOT_MAX_UPLOAD_MB", "50"))
MAP_API_KEY = os.getenv("MAP_API_KEY", "")
CITY_BOUNDS = os.getenv("CLEANSPOT_CITY_BOUNDS", "30.70,30.80,76.55,76.85")

app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024

REQUIRED_KEYS = {"id", "camera_id", "location", "timestamp", "trash_count", "latitude", "longitude"}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}
ALL_ALLOWED_EXTENSIONS = IMAGE_EXTENSIONS | VIDEO_EXTENSIONS
ALERT_TRASH_THRESHOLD = int(os.getenv("ALERT_TRASH_THRESHOLD", "3"))
ALERT_COOLDOWN_SECONDS = int(os.getenv("ALERT_COOLDOWN_SECONDS", "60"))


def _parse_city_bounds(raw_bounds: str) -> tuple[float, float, float, float]:
    default_bounds = (30.70, 30.80, 76.55, 76.85)
    try:
        lat_min, lat_max, lng_min, lng_max = [float(x.strip()) for x in raw_bounds.split(",")]
        if lat_min >= lat_max or lng_min >= lng_max:
            return default_bounds
        return lat_min, lat_max, lng_min, lng_max
    except (ValueError, AttributeError):
        return default_bounds


def _seeded_fraction(seed: str) -> float:
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big") / float(2**64 - 1)


def _simulate_coordinates(seed: str) -> tuple[float, float]:
    lat_min, lat_max, lng_min, lng_max = _parse_city_bounds(CITY_BOUNDS)
    lat_ratio = _seeded_fraction(f"{seed}-lat")
    lng_ratio = _seeded_fraction(f"{seed}-lng")
    latitude = round(lat_min + (lat_max - lat_min) * lat_ratio, 6)
    longitude = round(lng_min + (lng_max - lng_min) * lng_ratio, 6)
    return latitude, longitude


def ensure_log_file(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.write_text("[]\n", encoding="utf-8")


def _parse_timestamp(value: str) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def normalize_event(event: object) -> dict[str, Any] | None:
    if not isinstance(event, dict):
        return None

    camera_id = str(event.get("camera_id", "")).strip()
    location = str(event.get("location", "")).strip()
    timestamp = str(event.get("timestamp", "")).strip()
    if not camera_id or not location or not timestamp:
        return None

    try:
        trash_count = int(event.get("trash_count", 0))
    except (TypeError, ValueError):
        return None

    event_id = str(event.get("id", "")).strip()
    if not event_id:
        seed = f"{camera_id}|{location}|{timestamp}|{trash_count}"
        event_id = str(uuid5(NAMESPACE_URL, seed))

    latitude = event.get("latitude")
    longitude = event.get("longitude")
    try:
        latitude = float(latitude)
        longitude = float(longitude)
    except (TypeError, ValueError):
        latitude, longitude = _simulate_coordinates(event_id)

    normalized = {
        "id": event_id,
        "camera_id": camera_id,
        "location": location,
        "timestamp": timestamp,
        "trash_count": trash_count,
        "latitude": latitude,
        "longitude": longitude,
    }
    return normalized if REQUIRED_KEYS.issubset(normalized.keys()) else None


def recover_events_from_text(text: str) -> list[dict[str, Any]]:
    decoder = json.JSONDecoder()
    events: list[dict[str, Any]] = []
    idx = 0
    length = len(text)

    while idx < length:
        char = text[idx]
        if char in " \r\n\t,]":
            idx += 1
            continue
        try:
            obj, end = decoder.raw_decode(text, idx)
            if isinstance(obj, list):
                events.extend(item for item in (normalize_event(x) for x in obj) if item)
            else:
                normalized = normalize_event(obj)
                if normalized:
                    events.append(normalized)
            idx = end
        except JSONDecodeError:
            idx += 1
    return events


def load_detection_events(path: Path) -> list[dict[str, Any]]:
    ensure_log_file(path)
    try:
        raw = path.read_text(encoding="utf-8").strip()
    except OSError:
        logger.exception("Failed to read detections log file: %s", path)
        return []

    if not raw:
        return []

    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            events = [item for item in (normalize_event(x) for x in parsed) if item]
        else:
            normalized = normalize_event(parsed)
            events = [normalized] if normalized else []
    except JSONDecodeError:
        logger.warning("Detected corrupted/mixed JSON in %s. Recovering parsable events.", path)
        events = recover_events_from_text(raw)

    events.sort(key=lambda item: item.get("timestamp", ""))
    return events


def _moving_average(values: list[int]) -> float:
    return sum(values) / len(values) if values else 0.0


def compute_alert(events: list[dict[str, Any]]) -> dict[str, Any]:
    if not events:
        return {"high_alert": False, "alert_timestamp": None, "alert_reason": None, "moving_average_last_10": 0.0}

    last_event = events[-1]
    current_trash = int(last_event.get("trash_count", 0))
    previous_ten = [int(e.get("trash_count", 0)) for e in events[-11:-1]]
    fallback_window = [int(e.get("trash_count", 0)) for e in events[-10:]]
    moving_average = _moving_average(previous_ten if previous_ten else fallback_window)

    ratio_alert = moving_average > 0 and current_trash >= (2 * moving_average)

    recent = [int(e.get("trash_count", 0)) for e in events[-20:]]
    consecutive_alert = False
    for idx in range(2, len(recent)):
        if recent[idx] >= 3 and recent[idx - 1] >= 3 and recent[idx - 2] >= 3:
            consecutive_alert = True
            break

    high_alert = ratio_alert or consecutive_alert
    reason = None
    if ratio_alert:
        reason = "Current trash count is at least 2x moving average."
    elif consecutive_alert:
        reason = "Three consecutive events have trash count >= 3."

    return {
        "high_alert": high_alert,
        "alert_timestamp": last_event.get("timestamp") if high_alert else None,
        "alert_reason": reason,
        "moving_average_last_10": round(moving_average, 2),
    }


def build_stats(events: list[dict[str, Any]]) -> dict[str, Any]:
    total_events = len(events)
    total_trash_count = sum(int(event.get("trash_count", 0)) for event in events)
    average_trash_per_event = round(total_trash_count / total_events, 2) if total_events else 0.0

    parsed_times = [(_parse_timestamp(event.get("timestamp", "")), event) for event in events]
    parsed_times = [(t, e) for t, e in parsed_times if t is not None]

    events_per_minute = 0.0
    peak_trash_hour = "N/A"
    if parsed_times:
        latest_time = parsed_times[-1][0]
        minute_window_start = latest_time - timedelta(minutes=1)
        recent_events = [e for t, e in parsed_times if t >= minute_window_start]
        events_per_minute = round(len(recent_events), 2)

        hourly_totals: dict[str, int] = {}
        for timestamp, event in parsed_times:
            key = timestamp.strftime("%Y-%m-%d %H:00")
            hourly_totals[key] = hourly_totals.get(key, 0) + int(event.get("trash_count", 0))
        peak_trash_hour = max(hourly_totals, key=hourly_totals.get) if hourly_totals else "N/A"

    last_ten_avg = _moving_average([int(e.get("trash_count", 0)) for e in events[-10:]])
    previous_ten_avg = _moving_average([int(e.get("trash_count", 0)) for e in events[-20:-10]])
    trend_delta = round(last_ten_avg - previous_ten_avg, 2)
    if trend_delta > 0:
        trend_direction = "up"
    elif trend_delta < 0:
        trend_direction = "down"
    else:
        trend_direction = "flat"

    alert_state = compute_alert(events)

    return {
        "total_events": total_events,
        "total_trash_count": total_trash_count,
        "total_trash": total_trash_count,
        "average_trash_per_event": average_trash_per_event,
        "events_per_minute": events_per_minute,
        "peak_trash_hour": peak_trash_hour,
        "trend_direction": trend_direction,
        "trend_delta": trend_delta,
        **alert_state,
    }


def build_heatmap_payload(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "id": event["id"],
            "latitude": event["latitude"],
            "longitude": event["longitude"],
            "trash_count": event["trash_count"],
            "timestamp": event["timestamp"],
            "camera_id": event["camera_id"],
            "location": event["location"],
        }
        for event in events[-500:]
    ]


def _validate_extension(filename: str) -> bool:
    return Path(filename).suffix.lower() in ALL_ALLOWED_EXTENSIONS


def _run_yolo_on_source(source_path: Path, camera_id: str, location: str) -> tuple[bool, str]:
    if not YOLO_DETECT_SCRIPT.exists():
        return False, f"YOLO detect script not found: {YOLO_DETECT_SCRIPT}"

    before_events = load_detection_events(LOG_FILE)
    before_ids = {event["id"] for event in before_events}

    env = os.environ.copy()
    env["CLEANSPOT_LOG_FILE"] = str(LOG_FILE)
    env["CLEANSPOT_CAMERA_ID"] = camera_id
    env["CLEANSPOT_LOCATION"] = location
    env["CLEANSPOT_CITY_BOUNDS"] = CITY_BOUNDS

    cmd = [
        YOLO_PYTHON_BIN,
        str(YOLO_DETECT_SCRIPT),
        "--source",
        str(source_path),
        "--nosave",
    ]
    logger.info("Running YOLO detection command: %s", " ".join(cmd))

    try:
        completed = subprocess.run(
            cmd,
            cwd=str(YOLO_DIR),
            env=env,
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
    except Exception as exc:
        logger.exception("Failed to launch YOLO detection")
        return False, str(exc)

    if completed.returncode != 0:
        logger.error("YOLO detection failed: %s", completed.stderr[-500:])
        return False, completed.stderr[-500:] or "YOLO command failed"

    after_events = load_detection_events(LOG_FILE)
    new_events = [event for event in after_events if event["id"] not in before_ids]
    if not new_events:
        return True, "Processed successfully. No detection events were generated."
    return True, f"Processed successfully. Added {len(new_events)} new event(s)."


def _store_upload(file_storage) -> Path:
    filename = secure_filename(file_storage.filename or "")
    if not filename:
        raise ValueError("Missing upload filename.")
    if not _validate_extension(filename):
        raise ValueError("Unsupported file type.")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    temp_dir = Path(tempfile.mkdtemp(prefix="upload_", dir=UPLOAD_DIR))
    file_path = temp_dir / filename
    file_storage.save(file_path)
    return file_path


def _cleanup_temp_path(path: Path) -> None:
    try:
        if path.is_file():
            shutil.rmtree(path.parent, ignore_errors=True)
        elif path.exists():
            shutil.rmtree(path, ignore_errors=True)
    except Exception:
        logger.exception("Failed to cleanup temp path: %s", path)


def process_telegram_alerts(events: list[dict[str, Any]]) -> None:
    if not events:
        return
    for event in reversed(events[-100:]):
        queued = trigger_telegram_alert(
            event,
            threshold=ALERT_TRASH_THRESHOLD,
            cooldown_seconds=ALERT_COOLDOWN_SECONDS,
        )
        if queued:
            break


@app.route("/")
def home():
    return jsonify(
        {
            "message": "CleanSpot AI Backend Running",
            "log_file": str(LOG_FILE),
            "map_key_configured": bool(MAP_API_KEY),
        }
    )


@app.route("/health")
def health():
    log_exists = LOG_FILE.exists()
    return jsonify(
        {
            "status": "ok",
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "log_file_exists": log_exists,
            "yolo_script_exists": YOLO_DETECT_SCRIPT.exists(),
        }
    )


@app.route("/detections")
def get_detections():
    try:
        events = load_detection_events(LOG_FILE)
        process_telegram_alerts(events)
        return jsonify(events)
    except Exception:
        logger.exception("Unhandled error in /detections")
        return jsonify([])


@app.route("/stats")
def get_stats():
    try:
        events = load_detection_events(LOG_FILE)
        process_telegram_alerts(events)
        return jsonify(build_stats(events))
    except Exception:
        logger.exception("Unhandled error in /stats")
        return jsonify({"total_events": 0, "total_trash_count": 0, "high_alert": False}), 500


@app.route("/heatmap")
def get_heatmap():
    try:
        events = load_detection_events(LOG_FILE)
        return jsonify(build_heatmap_payload(events))
    except Exception:
        logger.exception("Unhandled error in /heatmap")
        return jsonify([])


@app.route("/test-telegram")
def test_telegram():
    try:
        if not telegram_credentials_configured():
            print("Telegram credentials not configured.")
            return jsonify(
                {
                    "ok": False,
                    "message": "Telegram credentials not configured.",
                }
            ), 400

        queued = send_test_telegram_alert_async()
        if queued:
            return jsonify(
                {
                    "ok": True,
                    "message": "Test Telegram alert queued.",
                }
            )
        return jsonify({"ok": False, "message": "Failed to queue test Telegram alert."}), 500
    except Exception:
        logger.exception("Unhandled error in /test-telegram")
        return jsonify({"ok": False, "message": "Unexpected error while testing Telegram integration."}), 500


@app.route("/upload", methods=["POST"])
def upload_media():
    if "file" not in request.files:
        return jsonify({"ok": False, "error": "No file part in request."}), 400

    camera_id = str(request.form.get("camera_id", "upload_cam")).strip() or "upload_cam"
    location = str(request.form.get("location", "Uploaded Zone")).strip() or "Uploaded Zone"

    try:
        file_path = _store_upload(request.files["file"])
    except ValueError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception:
        logger.exception("Failed to persist uploaded file")
        return jsonify({"ok": False, "error": "Failed to save upload."}), 500

    try:
        success, message = _run_yolo_on_source(file_path, camera_id, location)
        events = load_detection_events(LOG_FILE)
        return jsonify(
            {
                "ok": success,
                "message": message,
                "latest_event": events[-1] if events else None,
            }
        ), (200 if success else 500)
    finally:
        _cleanup_temp_path(file_path)


@app.route("/detect-frame", methods=["POST"])
def detect_frame():
    payload = request.get_json(silent=True) or {}
    image_data = payload.get("image")
    if not isinstance(image_data, str) or "," not in image_data:
        return jsonify({"ok": False, "error": "Invalid image payload."}), 400

    camera_id = str(payload.get("camera_id", "browser_cam")).strip() or "browser_cam"
    location = str(payload.get("location", "Live Stream")).strip() or "Live Stream"

    _, encoded = image_data.split(",", 1)
    try:
        decoded = base64.b64decode(encoded)
    except Exception:
        return jsonify({"ok": False, "error": "Unable to decode base64 frame."}), 400

    temp_dir = Path(tempfile.mkdtemp(prefix="frame_", dir=UPLOAD_DIR))
    frame_path = temp_dir / "frame.jpg"
    try:
        frame_path.write_bytes(decoded)
        success, message = _run_yolo_on_source(frame_path, camera_id, location)
        events = load_detection_events(LOG_FILE)
        return jsonify(
            {
                "ok": success,
                "message": message,
                "latest_event": events[-1] if events else None,
            }
        ), (200 if success else 500)
    finally:
        _cleanup_temp_path(frame_path)


@app.errorhandler(413)
def handle_large_file(_error):
    return jsonify({"ok": False, "error": f"File too large. Max upload size is {MAX_UPLOAD_MB} MB."}), 413


@app.errorhandler(Exception)
def handle_unexpected_error(error):
    if isinstance(error, HTTPException):
        return jsonify({"ok": False, "error": error.description}), error.code
    logger.exception("Unhandled backend error: %s", error)
    return jsonify({"ok": False, "error": "Unexpected server error."}), 500


if __name__ == "__main__":
    ensure_log_file(LOG_FILE)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    if not telegram_credentials_configured():
        print("Telegram credentials not configured.")
    logger.info("Using detections log file: %s", LOG_FILE)
    logger.info("Using YOLO detect script: %s", YOLO_DETECT_SCRIPT)
    app.run(debug=True)
