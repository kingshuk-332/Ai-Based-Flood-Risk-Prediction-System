# 📡 FloodPred REST API Reference Manual

Base URL (Local Development): `http://127.0.0.1:8000/api`

Interactive API Documentation:
- **Swagger UI**: `http://127.0.0.1:8000/docs`
- **ReDoc UI**: `http://127.0.0.1:8000/redoc`

All request and response bodies use `application/json`. Protected endpoints require `Authorization: Bearer <access_jwt>` with `"typ": "access"`. Rate-limited endpoints return `HTTP 429 Too Many Requests` with a `Retry-After` header (seconds).

---

## 1. Authentication Endpoints

### `POST /api/auth/login`
Authenticate user credentials (username is normalised with `.strip().lower()`) and receive an access JWT (`typ: "access"`). Rate-limited per `(client_ip, username)` as well as per `client_ip`.

**Request Body:**
```json
{
  "username": "admin",
  "password": "<configured-or-seeded-password>"
}
```

**Response (`200 OK`):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "admin",
    "email": "admin@floodpred.assam.gov.in",
    "role": "admin"
  }
}
```

**Error Responses:**
- `401 Unauthorized`: Invalid username or password.
- `422 Unprocessable Entity`: Missing or oversized fields (`> 128` chars).
- `429 Too Many Requests`: Rate limit exceeded (includes `Retry-After` header).

### `POST /api/auth/register`
Create a regular user account (`role: "user"`). Normalises `username` and `email` to lowercase.

- `username`: `3–50` chars matching `^[A-Za-z0-9_.-]{3,50}$` (HTML tags and special chars rejected with `422`).
- `email`: Valid RFC email (`EmailStr`), max `120` chars.
- `password`: `8–128` chars.

**Error Responses:**
- `409 Conflict`: Case-insensitive duplicate username or email.
- `422 Unprocessable Entity`: Validation failure (bad email, HTML in username, password `< 8` or `> 128` chars).
- `429 Too Many Requests`: Registration rate limit exceeded (`Retry-After` header).

### `GET /api/auth/me` 🔒 Authenticated
Return the profile of the currently authenticated user. Rejects password-reset tokens (`typ != "access"`) and tokens predating `password_changed_at` with `401 Unauthorized`.

### `POST /api/auth/forgot-password`
Issue a 15-minute single-use password-reset JWT (`typ: "password_reset"`) and dispatch an HTML-escaped transactional email (token redacted in simulation logs). Always returns `200 OK` for valid email syntax to prevent account enumeration (`422` on malformed email, `429` when rate-limited).

### `POST /api/auth/reset-password`
Consume a single-use `typ: "password_reset"` token, update the password, and record `password_changed_at` (invalidating the reset token against reuse and revoking all earlier access tokens).

**Error Responses:**
- `400 Bad Request` / `401 Unauthorized`: Invalid, expired, wrong-`typ` (e.g. access token), or already-used reset token.
- `422 Unprocessable Entity`: Password outside `8–128` characters.
- `429 Too Many Requests`: Rate limit exceeded (`Retry-After` header).

---

## 2. District Telemetry & Geoinformatics

### `GET /api/districts`
Retrieve all 33 Assam districts with risk classification, rainfall readings, and river status (`503` if database is unavailable).

### `GET /api/districts/{id}`
Retrieve district profile, historical flood event logs, local shelters, and hospitals (`404` if not found).

---

## 3. Real-Time Dashboard, Weather, Alerts & Facilities

- `GET /api/overview` — Monitored district summary, active advisories, and high-risk counts.
- `GET /api/metrics/top` — Statewide 24h rainfall, water level ratio, and flood probability snapshot.
- `GET /api/charts` — Multi-day precipitation, river stage, and probability trend series.
- `GET /api/weather/live` — Live Open-Meteo weather proxy (`502 Bad Gateway` on upstream failure or malformed JSON).
- `GET /api/alerts` & `POST /api/alerts` (🔒 Admin) — Active advisories and manual alert broadcast.
- `GET /api/shelters` & `GET /api/hospitals` — Relief camps and medical facilities.
- `GET /api/historical/events`, `GET /api/historical/rainfall`, `GET /api/news` — Historical flood records and news feed.

---

## 4. AI Flood Risk Prediction & Live District Telemetry

### `POST /api/predict`
Run the SHA-256-verified calibrated `HistGradientBoostingClassifier` in a worker thread and blend (`0.45` ML + `0.55` physical stress) to compute district flood risk.

- Accepts any of the 33 Assam districts by slug (`"kamrup-metro"`, `"dima-hasao"`, `"south-salmara"`) or display name (`"Kamrup Metropolitan"`, `"Dima Hasao"`, `"South Salmara-Mankachar"`).
- Uses **`riverDischargeM3s`** ($m^3/s$, `0–150000`). Legacy `riverLevel` is accepted as a **deprecated alias** for one release.
- Accepts optional multi-day history fields (`rainfallLag1d`, `rainfallLag2d`, `rainfallLag3d`, `rainfallLag7d`, `rainfall3d`, `rainfall7d`, `rainfall14d`, `rainfallMax7d`, `dryDays7d`, `consecutiveRainyDays`, `riverDischargeLag1d`, `riverDischarge3d`, `riverDischarge7d`, `temperatureLag1d`, `temperature3d`, `temperature7d`, `humidityLag1d`, `humidity3d`, `humidity7d`, `soilMoistureLag1d`, `soilMoisture3d`, `soilMoisture7d`, `month`).

**Request Body:**
```json
{
  "district": "Majuli",
  "rainfall": 135.0,
  "forecastRainfall": 110.0,
  "riverDischargeM3s": 18500.0,
  "humidity": 92.0,
  "temperature": 27.5,
  "soilMoisture": 48.0
}
```

**Response (`200 OK`):**
```json
{
  "floodProbability": 64.2,
  "riskCategory": "extreme",
  "rawModelProbability": 21.84,
  "calibratedScore": 64.21,
  "physicalFactor": 0.4521,
  "mlFactor": 0.8743,
  "inputQuality": "approximated",
  "approximatedFeatures": [
    "rainfall_lag_1d",
    "rainfall_change_1d",
    "rainfall_lag_2d",
    "rainfall_lag_3d",
    "rainfall_lag_7d",
    "rainfall_rolling_3d",
    "rainfall_rolling_7d",
    "rainfall_max_7d",
    "dry_days_7d",
    "consecutive_rainy_days",
    "river_discharge_m3s_lag_1d",
    "river_discharge_m3s_rolling_3d",
    "river_discharge_m3s_rolling_7d"
  ],
  "warnings": [],
  "confidence": null,
  "recommendation": "Activate emergency response and follow official evacuation guidance.",
  "protocolDirective": "Evacuation protocols active for low-lying char reaches. Activate emergency shelters and backup radio communications.",
  "modelStatus": "EXPERIMENTAL",
  "riskThresholds": {
    "moderate": 3.0,
    "high": 10.0,
    "extreme": 25.0
  },
  "isMock": false
}
```

> **Off-Season Warning**: Outside May–October (`month` in `1..4` or `11..12`), `warnings` includes `"off-season input"`.
> **Complete Input Quality**: When all lag/rolling history fields are supplied, `inputQuality` is `"complete"` and `approximatedFeatures` is `[]`.

**Error Responses:**
- `422 Unprocessable Entity`: Unknown district name (never encoded as `-1`), negative values, `rainfall > 2500`, or `riverDischargeM3s > 150000`.
- `503 Service Unavailable`: Model artifact missing, corrupt (SHA-256 mismatch), or schema-invalid when `ALLOW_MOCK_FALLBACK=false` (`{"detail": "...", "modelStatus": "Artifact Invalid", "isMock": false}`). When `ALLOW_MOCK_FALLBACK=true`, returns `200 OK` with `"isMock": true`.
- `429 Too Many Requests`: Per-IP prediction rate limit exceeded (`Retry-After` header).

### `GET /api/predict/live/{district_id}`
Fetch real-time weather, 24h precipitation forecast, soil moisture, and Open-Meteo river discharge ($m^3/s$) for a seeded district ID, cached per district for 5 minutes.

**Response (`200 OK`):**
```json
{
  "district": "majuli",
  "districtName": "Majuli",
  "rainfall": 42.5,
  "forecastRainfall": 68.0,
  "riverDischargeM3s": 18450.2,
  "riverLevel": 18450.2,
  "temperature": 29.4,
  "humidity": 88.0,
  "soilMoisture": 49.0,
  "isLive": true,
  "reason": null,
  "source": "Open-Meteo Live Streams (Weather & Flood APIs)"
}
```

When upstream Open-Meteo endpoints time out, return HTTP `5xx`, or emit invalid JSON, returns `200 OK` with `"isLive": false`, `"reason": "<ErrorType: details>"`, and `"source": "Historical Seasonal Baseline"`.

**Error Responses:**
- `404 Not Found`: Unknown `district_id` (does **not** fall back to Guwahati).
- `429 Too Many Requests`: Per-IP rate limit exceeded (`Retry-After` header).

### `GET /api/model/status`
Retrieve validated ML artifact metadata, schema/scikit-learn versions, temporal split statistics, and evaluation metrics.

**Response (`200 OK`):**
```json
{
  "isAvailable": true,
  "modelStatus": "EXPERIMENTAL",
  "algorithm": "HistGradientBoostingClassifier (Platt-calibrated)",
  "modelVersion": "schema-v1.0-sklearn-1.9.1",
  "schemaVersion": "1.0",
  "artifactSklearnVersion": "1.9.1",
  "runtimeSklearnVersion": "1.9.1",
  "sklearnVersionMismatch": false,
  "lastTrained": "2026-12-02T17:10:00+00:00",
  "trainRows": 54905,
  "splitStrategy": "temporal (train:2015-2021, val:2022-2023, test:2024-2025)",
  "validationMetrics": {
    "pr_auc": 0.1861,
    "roc_auc": 0.8252,
    "brier_score": 0.0486,
    "f1_at_0_5": 0.2567
  },
  "riskThresholds": {
    "moderate": 0.03,
    "high": 0.10,
    "extreme": 0.25
  },
  "warnings": []
}
```

If the artifact is missing or fails SHA-256/schema validation, returns `200 OK` with `"isAvailable": false` and `"modelStatus": "Artifact Invalid"`.

---

## 5. System Health

### `GET /api/health`
Check database connectivity and model file presence without exposing server filesystem paths.

```json
{
  "status": "ok",
  "modelAvailable": true,
  "modelFile": "experimental_baseline.joblib",
  "databaseAvailable": true,
  "databaseError": null
}
```
