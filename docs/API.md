# API Reference

Base URL: `http://127.0.0.1:8000/api` (local development). Interactive Swagger docs are available at `/docs` and ReDoc at `/redoc` whenever the backend is running.

All endpoints return JSON. Endpoints marked **Admin only** require a valid JWT for a user with the admin role, sent as `Authorization: Bearer <token>`.

## Authentication

### `POST /api/auth/login`

Verify credentials and return a user object plus JWT.

**Request**
```json
{ "username": "admin", "password": "admin123" }
```

**Response**
```json
{
  "token": "<jwt>",
  "user": { "id": 1, "username": "admin", "role": "admin" }
}
```

### `POST /api/auth/register`

Create a Regular User account. New accounts cannot self-elevate to admin.

**Request**
```json
{ "username": "newuser", "password": "password123" }
```

## Districts

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/districts` | All districts with current risk data | Public |
| GET | `/api/districts/{id}` | Single district: profile, shelters, hospitals, trend | Public |

## Dashboard

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/overview` | Top-level counts: monitored districts, active alerts, high-risk count | Public |
| GET | `/api/metrics/top` | Rainfall / river level / flood probability / weather summary cards | Public |
| GET | `/api/charts` | Daily trend series for dashboard charts | Public |

## Weather

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/weather/live` | Current weather snapshot | Public |

## Alerts

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/alerts` | Active emergency alerts | Public |
| POST | `/api/alerts` | Issue a new alert | Admin only |

## Facilities

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/shelters` | Flood relief shelters | Public |
| GET | `/api/hospitals` | Nearby medical facilities | Public |

## Historical Data

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/historical/events` | Past flood events with impact metrics | Public |
| GET | `/api/historical/rainfall` | Annual rainfall comparison | Public |

## News

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/news` | Disaster-management news feed | Public |

## Prediction

### `POST /api/predict`

Runs the flood-risk model (or fallback heuristic, see notice below) against a set of inputs.

**Request**
```json
{
  "district": "majuli",
  "rainfall": 120,
  "riverLevel": 6.5,
  "humidity": 80,
  "temperature": 28,
  "soilMoisture": 65,
  "forecastRainfall": 90
}
```

**Response**
```json
{
  "floodProbability": 78,
  "riskCategory": "high",
  "confidence": 91,
  "recommendation": "Prepare for possible evacuation...",
  "modelStatus": "trained"
}
```

> **Model status notice.** Until a trained model is present at the path configured by `FLOOD_MODEL_PATH`, this endpoint returns `modelStatus: "mock_untrained"` along with a deterministic fallback score. This fallback exists solely so frontend development and UI testing are not blocked by the absence of a model — it must never be presented to an end user as a verified flood forecast. See [ml/README.md](../ml/README.md) for training a model.

## Health

### `GET /api/health`

Reports backend status and whether a trained ML model is currently loaded.

```json
{ "status": "ok", "modelLoaded": true, "modelPath": "ml/artifacts/experimental_baseline.joblib" }
```
