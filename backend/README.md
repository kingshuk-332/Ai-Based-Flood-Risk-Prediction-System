# 🌊 FloodGuard Assam Backend

FastAPI backend service powering the FloodGuard Assam dashboard. Provides database models, REST APIs, authentication (JWT), and ML model prediction integration.

## 🚀 Quick Start

### 1. Environment Setup

Make sure Python 3.10+ is installed.

```powershell
# Create & activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install backend & ML dependencies
pip install -r backend/requirements.txt
```

### 2. Seed Database

Initialize SQLite tables and populate demo users, districts, CWC stations, readings, alerts, shelters, hospitals, and historical flood events:

```powershell
python -m backend.seed
```

This creates `backend/floodguard.db` seeded with:
- **Admin**: `username: admin`, `password: admin123`
- **User**: `username: user`, `password: user123`
- **33 Districts** of Assam with geography, river, & population metadata
- **123 CWC Monitoring Stations** imported from `database_raw/weather.json`
- **Time-series sensor readings** for rainfall and river water levels
- **Emergency alerts**, **Shelters**, **Hospitals**, and **Historical Flood Events**

### 3. Run Backend Server

```powershell
uvicorn backend.main:app --reload --port 8000
```

The API will be live at:
- **Base URL**: http://127.0.0.1:8000/api
- **Interactive OpenAPI Docs**: http://127.0.0.1:8000/docs
- **Redoc Docs**: http://127.0.0.1:8000/redoc

---

## 🔌 API Endpoints Summary

| Group | Method | Endpoint | Description | Access |
|---|---|---|---|---|
| **Health** | GET | `/api/health` | Backend and ML model health check | Public |
| **Auth** | POST | `/api/auth/login` | User login (returns JWT token) | Public |
| **Auth** | POST | `/api/auth/register` | User signup (regular user role) | Public |
| **Districts** | GET | `/api/districts` | List 33 districts with current risk & readings | Public |
| **Districts** | GET | `/api/districts/{id}` | Single district details, shelters, hospitals | Public |
| **Dashboard** | GET | `/api/overview` | Monitored count, current alerts, high risk count | Public |
| **Dashboard** | GET | `/api/metrics/top` | Rainfall, river level, probability, weather cards | Public |
| **Dashboard** | GET | `/api/charts` | Daily trends for rainfall, river level, & probability | Public |
| **Weather** | GET | `/api/weather/live` | Current weather snapshot | Public |
| **Alerts** | GET | `/api/alerts` | Active emergency alerts | Public |
| **Alerts** | POST | `/api/alerts` | Issue new alert | Admin only |
| **Facilities** | GET | `/api/shelters` | List flood relief shelters | Public |
| **Facilities** | GET | `/api/hospitals` | List nearby medical facilities | Public |
| **Historical** | GET | `/api/historical/events` | Past flood events with loss metrics | Public |
| **Historical** | GET | `/api/historical/rainfall` | Annual rainfall comparison | Public |
| **News** | GET | `/api/news` | Disaster management news feed | Public |
| **Predict** | POST | `/api/predict` | ML Flood Risk Prediction | Public |

---

## 🤖 ML Model Integration

The backend `/api/predict` endpoint automatically loads the trained ML model from `ml/artifacts/flood_model.joblib` (or `ml/artifacts/experimental_baseline.joblib`). 

To train the experimental baseline model and expose it:

```powershell
python -m ml.train_experimental_baseline
$env:FLOOD_MODEL_PATH = 'ml/artifacts/experimental_baseline.joblib'
uvicorn backend.main:app --reload --port 8000
```

If no model file exists, the endpoint falls back gracefully to a deterministic mock risk calculator so frontend developers can test UI interactions seamlessly.
