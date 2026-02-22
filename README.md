# CleanSpot AI

CleanSpot AI is an illegal dumping monitoring system that combines YOLOv5 detection, a Flask backend, and a React dashboard.

## What It Includes

- YOLOv5 event logging to `detections_log.json`
- Flask APIs:
  - `GET /health`
  - `GET /detections`
  - `GET /stats`
  - `GET /heatmap`
  - `GET /test-telegram`
  - `POST /upload`
  - `POST /detect-frame`
- Telegram alert integration with threshold, cooldown, and duplicate prevention
- React + Vite dashboard with:
  - live stats
  - trend chart
  - recent detections
  - red-mode hotspot heatmap (Leaflet)
  - camera capture + upload workflow

## Tech Stack

- Python, Flask, Flask-CORS
- YOLOv5 (Ultralytics ecosystem)
- React, Vite, Recharts
- Leaflet + `leaflet.heat`

## Project Structure

```text
CleanSpotAI/
├── backend/
│   ├── app.py
│   ├── telegram_alert.py
│   └── .env (local only, not committed)
├── frontend/
│   ├── src/
│   └── package.json
└── README.md
```

## Backend Setup

```powershell
cd backend
python -m pip install flask flask-cors requests python-dotenv
python app.py
```

Backend URL:

- `http://127.0.0.1:5000`

## Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

Frontend URL:

- `http://localhost:5173` (or next free Vite port)

## Environment Variables (`backend/.env`)

```env
TELEGRAM_BOT_TOKEN=PASTE_YOUR_NEW_TOKEN_HERE
TELEGRAM_CHAT_ID=PASTE_YOUR_CHAT_ID_HERE
ALERT_TRASH_THRESHOLD=3
ALERT_COOLDOWN_SECONDS=60
```

Optional:

```env
CLEANSPOT_LOG_FILE=C:\yolov5\detections_log.json
CLEANSPOT_YOLO_DIR=C:\yolov5
CLEANSPOT_YOLO_SCRIPT=C:\yolov5\detect.py
```

## Notes

- Do not commit real secrets.
- `backend/.env` is ignored by git.
- Telegram can be validated via `GET /test-telegram`.
