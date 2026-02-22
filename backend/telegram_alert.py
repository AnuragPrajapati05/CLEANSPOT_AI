"""
CleanSpot AI Telegram integration module.

Setup:
1) Open backend/.env
2) Paste your values for TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID
3) Restart Flask backend

Manual test:
from telegram_alert import send_test_telegram_alert_async
send_test_telegram_alert_async()
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta
from threading import Lock, Thread
from typing import Any

import requests


TELEGRAM_API_BASE = "https://api.telegram.org"
_alert_lock = Lock()
_last_alert_sent_at: dict[str, datetime] = {}
_alerted_event_ids: dict[str, datetime] = {}


def _read_credentials() -> tuple[str | None, str | None]:
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN")
    chat_id = os.getenv("TELEGRAM_CHAT_ID")
    return bot_token, chat_id


def telegram_credentials_configured() -> bool:
    bot_token, chat_id = _read_credentials()
    return bool(bot_token and chat_id)


def classify_severity(trash_count: int) -> str:
    if trash_count >= 6:
        return "Critical"
    if trash_count >= 3:
        return "Medium"
    return "Low"


def _build_alert_message(event: dict[str, Any]) -> str:
    camera_id = event.get("camera_id", "unknown")
    location = event.get("location", "unknown")
    trash_count = int(event.get("trash_count", 0))
    timestamp = event.get("timestamp", "unknown")
    latitude = event.get("latitude", "N/A")
    longitude = event.get("longitude", "N/A")
    severity = classify_severity(trash_count)
    maps_url = f"https://www.google.com/maps?q={latitude},{longitude}"

    return (
        "\U0001F6A8 CLEANSPOT AI ALERT \U0001F6A8\n\n"
        f"Severity: {severity}\n"
        f"Camera: {camera_id}\n"
        f"Location: {location}\n"
        f"Trash Count: {trash_count}\n"
        f"Time: {timestamp}\n\n"
        "Coordinates:\n"
        f"Lat: {latitude}\n"
        f"Lng: {longitude}\n\n"
        "View on Map:\n"
        f"{maps_url}"
    )


def _send_message(text: str) -> bool:
    bot_token, chat_id = _read_credentials()
    if not bot_token or not chat_id:
        return False

    url = f"{TELEGRAM_API_BASE}/bot{bot_token}/sendMessage"
    payload = {
        "chat_id": chat_id,
        "text": text,
        "disable_web_page_preview": False,
    }

    try:
        response = requests.post(url, json=payload, timeout=8)
        response.raise_for_status()
        body = response.json()
        if body.get("ok") is True:
            print("Telegram alert sent successfully")
            return True
        return False
    except Exception:
        return False


def send_telegram_alert(event: dict[str, Any]) -> bool:
    """
    Send one Telegram alert immediately.
    Returns False on any failure and never raises.
    """
    try:
        return _send_message(_build_alert_message(event))
    except Exception:
        return False


def _send_alert_worker(event: dict[str, Any]) -> None:
    send_telegram_alert(event)


def trigger_telegram_alert(event: dict[str, Any], threshold: int = 3, cooldown_seconds: int = 60) -> bool:
    """
    Queue Telegram alert with cooldown and duplicate prevention.
    - threshold: minimum trash_count to alert
    - cooldown_seconds: per-camera cooldown window
    Returns True when queued, otherwise False.
    """
    try:
        trash_count = int(event.get("trash_count", 0))
    except (TypeError, ValueError):
        return False

    if trash_count < threshold:
        return False
    if not telegram_credentials_configured():
        return False

    now = datetime.utcnow()
    expire_before = now - timedelta(hours=24)
    camera_id = str(event.get("camera_id", "unknown")).strip() or "unknown"
    event_id = str(event.get("id", "")).strip()

    with _alert_lock:
        for old_event_id, sent_at in list(_alerted_event_ids.items()):
            if sent_at < expire_before:
                del _alerted_event_ids[old_event_id]
        for old_camera_id, sent_at in list(_last_alert_sent_at.items()):
            if sent_at < expire_before:
                del _last_alert_sent_at[old_camera_id]

        if event_id and event_id in _alerted_event_ids:
            return False
        last_sent = _last_alert_sent_at.get(camera_id)
        if last_sent and (now - last_sent).total_seconds() < cooldown_seconds:
            return False

        _last_alert_sent_at[camera_id] = now
        if event_id:
            _alerted_event_ids[event_id] = now

    Thread(target=_send_alert_worker, args=(dict(event),), daemon=True).start()
    return True


def send_test_telegram_alert_async() -> bool:
    """
    Send a one-off integration test message asynchronously.
    """
    if not telegram_credentials_configured():
        return False

    def _worker() -> None:
        _send_message("\U0001F680 CleanSpot AI Telegram integration successful.")

    Thread(target=_worker, daemon=True).start()
    return True
