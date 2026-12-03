# 🌊 FloodPred — Backend Service

Asynchronous FastAPI backend powering the **FloodPred Assam** flood monitoring, hydrological telemetry, and risk forecasting platform across all 33 districts of Assam.

---

## 🚀 Key Features

- **Async SQLite Persistence & Startup Migrations (`backend/database.py`)**: Powered by SQLAlchemy 2 async engine (`sqlite+aiosqlite:///backend/floodguard.db`) with idempotent startup schema migrations and time-series indexes (`timestamp` and composite `(station_id, timestamp)`) on `water_level_readings`.
- **33 Assam Districts & 91 Active CWC Gauge Stations**: Pre-seeded with all **33 canonical Assam districts** (normalised via `ml/district.py::normalize_district`) and **91 active Central Water Commission (CWC) gauge stations** carrying captured water-level readings out of the 123-station Assam snapshot (`backend/scrapers/cwc_snapshot_2026-07-28.json`), plus optional `database_raw/weather.json` import.
- **Hardened JWT Auth, Single-Use Resets & Dual Session Modes (`backend/auth.py`, `routers/auth.py`)**:
  - Strict JWT `typ` claim separation (`"access"` vs. `"password_reset"`) and sub-second monotonic `iat` validation against `users.password_changed_at` (enforcing single-use password resets and immediate revocation of pre-reset sessions).
  - **Default Bearer Mode (`AUTH_COOKIE_MODE=false`)** alongside **Opt-In `HttpOnly` Cookie Mode (`AUTH_COOKIE_MODE=true`)**, which sets `floodpred_session` (`HttpOnly`, `SameSite=Lax`, `Secure` outside `development`) and `floodpred_csrf`, enforces constant-time `secrets.compare_digest` double-submit `X-CSRF-Token` checks (`HTTP 403`) on cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` requests (while preserving Bearer header precedence), clears cookies on `POST /api/auth/logout`, and rejects wildcard `CORS_ORIGINS="*"` at startup.
- **Pluggable Multi-Worker Rate Limiting (`backend/rate_limit.py`)**:
  - Supports `RATE_LIMIT_BACKEND=memory` (`InMemoryRateLimiter`, single-worker default) and `RATE_LIMIT_BACKEND=redis` (`RedisRateLimiter`, atomic Lua `EVAL` sorted-set `ZSET` sliding window with `0.08s` socket/connect timeouts and zero retries).
  - Isolates sliding-window buckets per endpoint (`login` keyed by `(ip, username)` + per-IP ceiling, `register`, `forgot_password`, `reset_password`, `predict`, `predict_live`), honours `X-Forwarded-For` solely from `TRUSTED_PROXIES`, returns `HTTP 429` with `Retry-After`, and degrades automatically to `InMemoryRateLimiter` (never failing open) if Redis is unreachable — surfacing `rateLimiterBackend` and `rateLimiterDegraded` on `GET /api/health`.
- **HTTP Security Headers & Tier `(i)` CSP (`backend/security_headers.py`)**: `SecurityHeadersMiddleware` attaches production zero-`'unsafe-inline'` `Content-Security-Policy` (`style-src 'self' https://fonts.googleapis.com; style-src-elem 'self' https://fonts.googleapis.com; style-src-attr 'none'; frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`.
- **Threadpool ML Inference & Validated Live Telemetry (`routers/predict.py`)**: Verifies `ml/artifacts/experimental_baseline.joblib.sha256` via `ml/artifact.py::load_artifact`, offloads CPU inference through `anyio.to_thread.run_sync` with a single-thread `ThreadpoolController`, blends `0.45` calibrated ML + `0.55` physical stress over `riverDischargeM3s`, fails closed with `HTTP 503` if the artifact is invalid (unless `ALLOW_MOCK_FALLBACK=true`), and caches validated Open-Meteo telemetry per district (`isLive` / `reason`).

---

## 🛠️ Quick Start (Run From Repository Root)

### 1. Environment & Locked Dependencies

Standardized on **Python `3.12`** ([`../.python-version`](../.python-version)):

```bash
python -m venv .venv
.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate

pip install -r backend/requirements.lock -r ml/requirements.lock -r requirements-dev.lock
pip check
cp .env.example .env
```

### 2. Database Seeding (Zero Hardcoded Credentials)

Populate `backend/floodguard.db` with all 33 Assam districts, 91 active CWC snapshot stations and water-level readings, shelters, hospitals, historical flood records, and user accounts:

```bash
python -m backend.seed
```

- **Development / Non-Production (`ENVIRONMENT=development`)**: Reads `SEED_ADMIN_PASSWORD` and `SEED_USER_PASSWORD` from `.env`. When unset, generates strong random one-time passwords (`secrets.token_urlsafe(16)`) for `admin` and `user` and prints them **once** to stdout (never hardcoded `admin123` / `user123`).
- **Production (`ENVIRONMENT=production`)**: Requires `SEED_ADMIN_PASSWORD` (exits `1` if missing), enforces non-default `SECRET_KEY >= 32` chars, and omits the demo `user` account.

### 3. (Optional) Start Redis for Multi-Worker Rate Limiting

```bash
docker compose up -d redis
# Set RATE_LIMIT_BACKEND=redis and REDIS_URL=redis://localhost:6379/0 in .env
```

### 4. Start API Server

```bash
uvicorn backend.main:app --reload --port 8000
```

- **API Base**: `http://127.0.0.1:8000/api`
- **Health & Rate-Limiter Status**: `http://127.0.0.1:8000/api/health`
- **Model Artifact Status**: `http://127.0.0.1:8000/api/model/status`
- **OpenAPI / ReDoc**: `http://127.0.0.1:8000/docs` | `http://127.0.0.1:8000/redoc`

---

## 📂 Directory Layout

```
backend/
├── auth.py               # Password hashing, JWT typ claims, cookies, CSRF & session revocation
├── config.py             # Pydantic Settings, SECRET_KEY, CORS & rate-limit backend validator
├── database.py           # Async SQLAlchemy engine, session factory & idempotent startup migrations
├── floodguard.db         # Local SQLite database (gitignored; created by python -m backend.seed)
├── main.py               # FastAPI app factory, CORS guard, SecurityHeadersMiddleware & /api/health
├── rate_limit.py         # InMemoryRateLimiter + RedisRateLimiter (atomic Lua ZSET) + Retry-After
├── requirements.txt      # Direct backend runtime dependencies
├── requirements.lock     # Universal PEP 508 pinned backend dependency closure
├── risk.py               # Heuristic district risk & live advisory helpers
├── security_headers.py   # Build-parity Content-Security-Policy & HTTP security header middleware
├── seed.py               # Environment-aware database initializer & CWC snapshot fallback seeder
├── models/               # SQLAlchemy ORM models (Alert, District, FloodEvent, Hospital, WaterLevelReading, Shelter, Station, SystemConfig, User)
├── routers/              # Modular FastAPI routers (admin, alerts, auth, dashboard, districts, facilities, historical, news, predict, weather)
├── schemas/              # Strict Pydantic v2 request/response schemas (bounded numeric & regex checks)
├── scrapers/             # cwc_scraper.py (cwc_snapshot_2026-07-28.json) & asdma_scraper.py
├── services/             # Validated TTL-cached live_weather.py, live_river.py & HTML-escaped email.py
└── tests/                # Hermetic pytest suite (conftest.py isolated temp SQLite DB & rate-limit reset)
```

---

## 🧪 Hermetic Testing (`backend/tests/conftest.py`)

`backend/tests/conftest.py` binds every test and FastAPI lifespan run to an isolated temporary SQLite database, resets rate-limiter and telemetry caches before each test, and asserts that `backend/floodguard.db` is never created or modified:

```bash
.venv\Scripts\python.exe -m pytest backend/tests -q -p no:randomly -W error::sklearn.exceptions.InconsistentVersionWarning
```
