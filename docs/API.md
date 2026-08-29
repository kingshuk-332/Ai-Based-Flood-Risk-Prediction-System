# 📡 REST API Reference Manual

Base URL (Local Development): `http://127.0.0.1:8000/api`

Interactive API Documentation:
- **Swagger UI**: `http://127.0.0.1:8000/docs`
- **ReDoc UI**: `http://127.0.0.1:8000/redoc`

All request and response bodies use standard `application/json`. Endpoints marked **🔒 Admin Only** require an `Authorization: Bearer <jwt_token>` header.

---

## 1. Authentication Endpoints

### `POST /api/auth/login`
Authenticate user credentials and receive a JWT session token.

**Request Body:**
```json
{
  "username": "admin",
  "password": "admin123"
}
```

**Response (200 OK):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "admin",
    "email": "admin@floodguard.assam.gov.in",
    "role": "admin"
  }
}
```

### `POST /api/auth/register`
Create a new regular user account (`role: user`).

**Request Body:**
```json
{
  "username": "citizen_guwahati",
  "email": "citizen@example.com",
  "password": "SecurePassword123"
}
```

### `POST /api/auth/forgot-password`
Request password reset link or verification code for an account.

### `POST /api/auth/reset-password`
Reset password using token/verification payload.

---

## 2. District Telemetry & Geoinformatics

### `GET /api/districts`
Retrieve all 33 Assam districts with real-time risk classification, rainfall readings, and river status.

**Response (200 OK):**
```json
[
  {
    "id": 1,
    "name": "Majuli",
    "state": "Assam",
    "riskLevel": "high",
    "rainfall": 142.5,
    "waterLevel": 86.4,
    "dangerLevel": 85.0,
    "population": 167300,
    "areaKm2": 880.0,
    "lat": 26.95,
    "lng": 94.16
  }
]
```

### `GET /api/districts/{id}`
Retrieve profile, historical flood event logs, local shelters, and hospitals for a specific district.

---

## 3. Real-Time Dashboard & Analytics

### `GET /api/overview`
Summary statistics for monitored regions, active severe alerts, and high-risk zones.

### `GET /api/metrics/top`
Top card telemetry: average 24h rainfall, river water level ratio, statewide flood probability index, and weather condition snapshot.

### `GET /api/charts`
Multi-day historical and forecast trends for precipitation, river stage heights, and probability trajectories.

---

## 4. Emergency Alerts & Relief Facilities

### `GET /api/alerts`
Retrieve all active district emergency advisories and evacuation warnings.

### `POST /api/alerts` 🔒 Admin Only
Broadcast a newly issued disaster advisory or flood warning.

**Request Body:**
```json
{
  "districtId": 1,
  "severity": "extreme",
  "title": "Brahmaputra Embankment Breach Warning",
  "message": "Water levels at Majuli station have exceeded danger level by 1.4m. Initiate pre-evacuation immediately."
}
```

### `GET /api/shelters`
List relief camps and emergency shelters with geolocations, capacities, and contact numbers.

### `GET /api/hospitals`
List medical centers and trauma response units with operational readiness status.

---

## 5. AI Flood Risk Prediction & XAI Engine

### `POST /api/predict`
Run the trained machine learning inference pipeline (or calibrated physics fallback) against specified district conditions.

**Request Body:**
```json
{
  "district": "Majuli",
  "rainfall": 135.0,
  "riverLevel": 86.8,
  "humidity": 92.0,
  "temperature": 27.5,
  "soilMoisture": 48.0,
  "forecastRainfall": 110.0
}
```

**Response (200 OK):**
```json
{
  "floodProbability": 84.5,
  "riskCategory": "extreme",
  "rawModelProbability": 28.4,
  "calibratedScore": 84.5,
  "confidence": 92,
  "recommendation": "Activate emergency response and follow official evacuation guidance.",
  "protocolDirective": "Evacuation protocols active for low-lying char reaches. Activate emergency shelters and backup radio communications.",
  "modelStatus": "Active ML Engine (Verified)",
  "riskThresholds": {
    "moderate": 3.0,
    "high": 10.0,
    "extreme": 25.0
  }
}
```

### `GET /api/model/status`
Retrieve active ML model metadata, architecture details, train split statistics, and validation scores.

**Response (200 OK):**
```json
{
  "isAvailable": true,
  "modelStatus": "Active ML Engine (Verified)",
  "algorithm": "HistGradientBoostingClassifier (scikit-learn)",
  "modelVersion": "HGB-v2.4-Hydrology",
  "lastTrained": "2026-08-28",
  "trainRows": 54905,
  "splitStrategy": "temporal (train:2015-2021, val:2022-2023, test:2024-2025)",
  "validationMetrics": {
    "pr_auc": 0.1239,
    "roc_auc": 0.7755,
    "precision_at_0_5": 0.312,
    "recall_at_0_5": 0.684
  },
  "riskThresholds": {
    "moderate": 0.03,
    "high": 0.10,
    "extreme": 0.25
  }
}
```

---

## 6. Historical Data & News Feed

### `GET /api/historical/events`
Past disaster occurrences (2015–2025) including affected human population, livestock impact, crop area damage, and estimated economic loss.

### `GET /api/historical/rainfall`
Annual and seasonal rainfall comparison across Assam river sub-basins.

### `GET /api/news`
Disaster management bulletins and public meteorological notices.

---

## 7. System Health

### `GET /api/health`
System operational status and model artifact presence confirmation.

**Response (200 OK):**
```json
{
  "status": "ok",
  "modelLoaded": true,
  "modelPath": "ml/artifacts/experimental_baseline.joblib"
}
```
