# 🏛️ System Architecture Specification

## 1. High-Level Architecture Overview

FloodPred Assam is engineered as a decoupled disaster management platform delivering real-time flood monitoring, hydrological risk simulation, and early warning intelligence across Assam's 33 districts.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            REACT FRONTEND (Vite)                            │
│  - Route-Level Lazy Code Splitting & Strict Content-Security-Policy (CSP)   │
│  - React-Leaflet GIS Map (Assam Rivers, District Boundaries, CWC Gauges)    │
│  - Real-Time Hydrometric Dashboard & Dynamic Trend Charts (ApexCharts)      │
│  - Explainable AI (XAI) Risk Simulator & Blend Waterfall Analysis           │
│  - Emergency Alerts, Hospital/Shelter Routing & On-Demand PDF/Excel Export  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTP / JSON REST APIs
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          FASTAPI BACKEND SERVICE                            │
│  - Async SQLAlchemy ORM & Idempotent Startup Migrations (`backend/database`)│
│  - JWT Authentication (`typ` separation + single-use reset invalidation)    │
│  - Per-(IP, User) & Per-Endpoint Rate Limiting (`backend/rate_limit.py`)    │
│  - Threadpool ML Inference + Validated Live Telemetry (`predict.py`)        │
└───────────────────┬─────────────────────────────────────┬───────────────────┘
                    │                                     │
                    ▼                                     ▼
┌──────────────────────────────────────┐  ┌───────────────────────────────────┐
│          SQLITE PERSISTENCE          │  │       MACHINE LEARNING ENGINE     │
│       (`backend/floodguard.db`)      │  │    (`ml/artifacts/*.joblib`)      │
│  - 33 Districts & Boundary Metadata  │  │  - HistGradientBoostingClassifier │
│  - 55+ CWC Monitoring Stations       │  │  - Platt-Calibrated Probabilities │
│  - Indexed Water Level Time Series   │  │  - SHA-256 Sidecar Verification   │
│  - Emergency Shelters & Hospitals    │  │  - Canonical Schema v1.0 (`EXPERIMENTAL`) │
└──────────────────────────────────────┘  └───────────────────────────────────┘
```

---

## 2. Component Breakdown

### 2.1 Frontend Architecture (`src/`)

- **State Management & Session Migration**: Built around React Context (`AuthContext`, `LanguageContext`) and service facades in `src/services/`. Browser sessions are stored under `floodpred_auth` (with automatic one-time migration from legacy `floodguard_auth` so existing user sessions never break).
- **Explicit Backend vs. Demo Mode**: `src/lib/runtimeConfig.js` defaults to live backend mode (`VITE_USE_BACKEND=true`). Offline UI simulation requires explicit `VITE_USE_BACKEND=false`, which renders a visible **DEMO MODE** banner; demo credentials exist exclusively under `import.meta.env.DEV` and are stripped from production bundles.
- **Bundle Splitting**: All 20 route pages are loaded via `React.lazy` + `<Suspense>`, vendor libraries (`react`, `leaflet`, `recharts`, `apexcharts`, `jspdf`, `xlsx`) are isolated into dedicated chunks, and PDF/Excel exporters dynamically `import('jspdf')` and `import('xlsx')` on demand.
- **Honest Telemetry Provenance**: Whenever upstream weather or river sensors fail or time out (`isLive: false`), the UI surfaces an explicit **NOT LIVE / Fallback** badge alongside the failure `reason`.

### 2.2 Backend Architecture (`backend/`)

- **FastAPI Core**: Asynchronous ASGI application with modular routers:
  - `routers/auth.py`: Validated registration/login (`EmailStr`, regex username allowlist, case-insensitive uniqueness), `/api/auth/me`, and single-use password resets.
  - `routers/predict.py`: Cached SHA-256-verified artifact loading (`ml/artifact.py`), `anyio.to_thread.run_sync` CPU offloading, monotonic risk blending, and TTL-cached live district telemetry (`/api/predict/live/{district_id}`).
  - `routers/districts.py`, `routers/dashboard.py`, `routers/alerts.py`, `routers/facilities.py`, `routers/historical.py`, `routers/news.py`, `routers/weather.py`, `routers/admin.py`: Domain endpoints with specific exception handling (`SQLAlchemyError`, `httpx.HTTPError`, `ValueError`) and structured logging.
- **Database Persistence & Indexes**: Async SQLAlchemy with `aiosqlite`. `water_level_readings` defines `(timestamp)` and composite `(station_id, timestamp)` indexes, applied automatically via idempotent startup migrations (`backend/database.py`).

---

## 3. Hydrological Data, ML Calibration & Risk Blending (`ml/` & `backend/routers/predict.py`)

### 3.1 Data Sources & Leakage-Safe Feature Engineering

1. **NASA GPM IMERG** daily precipitation (2015–2025), **Open-Meteo Archive & Flood API** weather/soil moisture and river discharge ($m^3/s$), **Assam Static DEM** geomorphology, and **ASDMA** historical flood labels.
2. **Complete Daily Calendar Reindexing**: Before computing 1-day/3-day/7-day diffs, lags, or 72-hour forward flood windows, `ml/pipeline.py` reindexes each district onto a contiguous daily calendar (`freq="D"`) so missing observations never collapse multi-day gaps into 1-day deltas.
3. **Canonical District Normalisation**: `ml/district.py::normalize_district` maps all 33 district slugs, display names, and CWC/historical aliases to `ml/preprocessed_v2/district_label_mapping.json`. Unknown districts fail fast with HTTP `422` rather than encoding `-1`.
4. **Temporal Split & Calibration**:
   - **Train**: 2015–2021 | **Validation**: 2022–2023 | **Test**: 2024–2025
   - `HistGradientBoostingClassifier` probabilities are calibrated on the validation split via sigmoid Platt scaling (`CalibratedClassifierCV(FrozenEstimator(base_model), method="sigmoid")`), and the artifact is persisted with `schema_version="1.0"`, pinned `scikit-learn` version metadata, and a `.sha256` digest verified in constant time prior to `joblib.load`. Because rare-event precision at the operating threshold requires operational human review, model status is reported transparently as **`EXPERIMENTAL`**.

### 3.2 Hybrid 0.45 ML / 0.55 Physical Stress Blend Weights

Operational `/api/predict` scores combine two monotonic signals in `[0.0, 1.0]`:

$$\text{blended\_prob} = 0.45 \times \text{mlFactor} + 0.55 \times \text{physicalFactor}$$

- **`mlFactor` (weight `0.45`)**: Piecewise-monotonic mapping of the calibrated model probability (`rawModelProbability`) aligned to the rare-event cut-offs (`moderate=0.03`, `high=0.10`, `extreme=0.25`), capturing nonlinear district elevation, slope, drainage density, and multi-day antecedent wetness learned from historical Assam floods.
- **`physicalFactor` (weight `0.55`)**: Monotonic hydrological stress function combining effective rainfall (`50%`), river discharge in $m^3/s$ (`40%`), and soil moisture saturation (`10%`). Weighting physical stress at `0.55` and ML classification at `0.45` guarantees strict monotonicity in rainfall and river discharge (higher rain or discharge never reduces risk) while preventing tree plateau artifacts under extreme or synthetic stress-test inputs.
- **Single-Source Thresholding**: Both `riskCategory` and `riskThresholds` (`3.0%` moderate, `10.0%` high, `25.0%` extreme) derive from a single `_category()` helper.
- **Input Feature Transparency**: When optional multi-day lag/rolling fields (`rainfallLag1d`, `rainfall3d`, `riverDischargeLag1d`, etc.) are supplied, `inputQuality` is `"complete"` (`approximatedFeatures: []`); when omitted, approximated features are enumerated explicitly in `approximatedFeatures` (`inputQuality: "approximated"`).

### 3.3 Off-Season Out-of-Distribution (OOD) Note

Historical Assam flood events in the ASDMA archive occur predominantly during the pre-monsoon and monsoon window (**May–October**, months `5–10`). Rather than silently overriding off-season requests to `month=7` (July), `/api/predict` preserves the true observation month and `monsoon_phase` encoding, and appends `"warnings": ["off-season input"]` whenever `month` falls outside May–October (`11–4`) so downstream operators and UI consumers know the input lies outside the primary monsoon flood regime.

---

## 4. Security, CSP & Authentication Architecture

### 4.1 JWT Claims, Single-Use Resets & Rate Limiting

- **Secret Enforcement**: Outside `ENVIRONMENT=development`, startup refuses default or `< 32`-character `SECRET_KEY` values.
- **Strict Token `typ` Separation**: Access tokens carry `"typ": "access"` and password-reset tokens carry `"typ": "password_reset"`. `get_current_user` rejects reset tokens (`HTTP 401`), and `/api/auth/reset-password` rejects access tokens (`HTTP 400`).
- **Single-Use Reset & Session Invalidation**: Every token embeds a sub-second monotonic `iat` claim. Completing a password reset updates `users.password_changed_at`, immediately invalidating both the consumed reset token and any pre-reset access tokens.
- **Isolated Rate Limiting**: `backend/rate_limit.py` enforces separate sliding-window buckets per endpoint (`login` keyed by `(ip, username)` plus a higher per-IP ceiling, `register`, `forgot_password`, `reset_password`, `predict`, `predict_live`), honours `X-Forwarded-For` exclusively from configured `TRUSTED_PROXIES`, and returns `HTTP 429` with `Retry-After`.

### 4.2 Browser `localStorage` JWT Trade-Off & Strict Content-Security-Policy (CSP)

- **Architectural Trade-Off**: FloodPred's decoupled SPA/API deployment stores the session JWT under `localStorage["floodpred_auth"]` and attaches it via `Authorization: Bearer <token>`. Compared with cookies, `localStorage` avoids cross-origin `SameSite` friction and ambient CSRF exposure when the Vite frontend and FastAPI backend are hosted on separate origins, at the trade-off that any same-origin XSS vulnerability could read `localStorage`.
- **Defense-in-Depth Mitigations**:
  1. **Strict CSP (`index.html`)**: Enforces `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`, completely blocking inline scripts (`'unsafe-inline'` is prohibited in `script-src`) and `eval()` while permitting required stylesheet, font, OpenStreetMap/CARTO/ArcGIS map tile, and Open-Meteo/API `connect-src` origins.
  2. **Input Sanitization & Escaping**: Usernames are restricted to `^[A-Za-z0-9_.-]{3,50}$`, emails are validated via `EmailStr` (`<= 120` chars), React escapes rendered text nodes by default, and transactional emails HTML-escape all user values while redacting reset tokens from server logs.
  3. **Production Reverse-Proxy Option**: When deploying frontend and API behind a single HTTPS domain, operators requiring zero JS token access can front token issuance with an `HttpOnly; Secure; SameSite=Lax` session cookie paired with a CSRF token header.
