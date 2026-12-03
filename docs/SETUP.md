# 🛠️ Setup & Execution Guide

FloodPred is engineered as a decoupled, full-stack disaster management and flood forecasting application with three primary components:
1. **Frontend (`src/`)**: React 18 + Vite 6 dashboard with 20 lazy-loaded routes, `ChunkErrorBoundary`, Tier `(i)` zero-`'unsafe-inline'` Content-Security-Policy, Leaflet GIS mapping, ApexCharts & Recharts analytics, explainable AI breakdown, and on-demand `ExcelJS` / `jsPDF` exports.
2. **Backend API (`backend/`)**: Asynchronous FastAPI service providing SQLite persistence, dual-mode authentication (Bearer JWT + opt-in `HttpOnly` cookie / CSRF), pluggable in-memory + Redis Lua sliding-window rate limiting, HTTP security headers, and validated Open-Meteo weather/river discharge proxies.
3. **Machine Learning Engine (`ml/`)**: Leakage-safe daily-reindexed feature pipeline, Platt-calibrated `HistGradientBoostingClassifier` (`EXPERIMENTAL`), and constant-time SHA-256-verified artifact loader.

> **Standardized Runtimes**: **Python `3.12`** (pinned in [`.python-version`](../.python-version)) and **Node.js `22` LTS** (pinned in [`.nvmrc`](../.nvmrc)). Python `3.13` is also compatible for local development.

---

## 💻 Option 1: Explicit Frontend Demo Mode (Offline UI Testing Only)

> [!IMPORTANT]
> Always execute backend, ML, and E2E Python commands (`python -m backend.seed`, `uvicorn backend.main:app`, `pytest`) from the **repository root directory** so package imports and relative SQLite/artifact paths resolve consistently.

By default, the frontend operates in **live backend mode** (`VITE_USE_BACKEND=true`). To test the UI offline without running FastAPI, explicitly opt into Demo Mode:

```bash
npm ci
cp .env.example .env
```

In `.env`, set:
```env
VITE_USE_BACKEND=false
```

```bash
npm run dev
```

When `VITE_USE_BACKEND=false`, the UI displays a prominent **DEMO MODE** banner. Client-side demo accounts (`admin` / `user`) exist strictly under `import.meta.env.DEV` and are stripped completely from production builds (`npx vite build`).

---

## 💻 Option 2: Full Stack Setup (Frontend + FastAPI Backend + ML)

### 2.1 Python Virtual Environment & Universal Lockfiles

Install from the committed universal PEP 508 `.lock` files (`backend/requirements.lock`, `ml/requirements.lock`, `requirements-dev.lock`) to guarantee exact dependency parity across Windows and Linux:

```bash
# Create and activate Python virtual environment from repository root
python -m venv .venv

# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# Windows (Command Prompt)
.venv\Scripts\activate.bat
# macOS / Linux
source .venv/bin/activate

# Install exact pinned runtime + dev/test dependencies and verify closure
pip install -r backend/requirements.lock -r ml/requirements.lock -r requirements-dev.lock
pip check
```

### 2.2 Environment Configuration

```bash
cp .env.example .env
```

Key environment variables (see [`.env.example`](../.env.example) and [`backend/config.py`](../backend/config.py)):

| Variable | Target | Description | Default |
|---|---|---|---|
| `ENVIRONMENT` | Backend | Runtime mode (`development`, `staging`, `production`). Non-development enforces `SECRET_KEY >= 32` chars, `Secure` cookies, and disables demo `user` seeding. | `development` |
| `SECRET_KEY` | Backend | JWT signing secret (`>= 32` random chars required outside `development`). | Dev placeholder (logs warning) |
| `AUTH_COOKIE_MODE` | Backend | Opt-in `HttpOnly` `floodpred_session` + `floodpred_csrf` double-submit `X-CSRF-Token` mode (`false` keeps Bearer `localStorage` default). | `false` |
| `DATABASE_URL` | Backend | SQLAlchemy async database URL (run from repo root if relative). | `sqlite+aiosqlite:///backend/floodguard.db` |
| `CORS_ORIGINS` | Backend | Comma-separated allowed browser origins (must be explicit and non-`*` when `AUTH_COOKIE_MODE=true`). | `http://localhost:5173,http://127.0.0.1:5173` |
| `RATE_LIMIT_BACKEND` | Backend | Sliding-window rate-limiter backend: `memory` (single-worker dev) or `redis` (atomic Lua `ZSET` multi-worker prod with automatic fallback to `memory`). | `memory` |
| `REDIS_URL` | Backend | Redis connection URL used when `RATE_LIMIT_BACKEND=redis`. | `redis://localhost:6379/0` |
| `TRUSTED_PROXIES` | Backend | Comma-separated proxy IPs trusted for `X-Forwarded-For`. | `""` |
| `ALLOW_MOCK_FALLBACK` | Backend | Permit heuristic mock prediction when ML artifact is missing/invalid (`false` fails closed with HTTP `503`). | `false` |
| `SEED_ADMIN_PASSWORD` | Backend | Admin password used by `python -m backend.seed` (required in `production`; one-time random password generated in dev if blank). | `""` |
| `SEED_USER_PASSWORD` | Backend | Non-production `user` password (one-time random password generated in dev if blank; omitted in `production`). | `""` |
| `FLOOD_MODEL_PATH` | Backend | Path to trained canonical `.joblib` model artifact (verified against `.joblib.sha256`). | `ml/artifacts/experimental_baseline.joblib` |
| `DATABASE_RAW_DIR` | Backend | Directory containing optional raw seed inputs (`database_raw/`). | `database_raw` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_FROM` | Backend | Transactional SMTP settings (simulated locally with token redaction when `SMTP_HOST` is unset). | Unset / `587` |
| `FRONTEND_URL` | Backend | Base frontend URL used in password-reset links. | `http://localhost:5173` |
| `VITE_USE_BACKEND` | Frontend | Explicit backend toggle (`true` by default; `false` enables offline DEMO MODE). | `true` |
| `VITE_AUTH_COOKIE_MODE` | Frontend | Pair with `AUTH_COOKIE_MODE=true` to enable Axios `withCredentials`, `X-CSRF-Token`, and token-free storage. | `false` |
| `VITE_API_URL` | Frontend | REST API base URL (`VITE_API_BASE_URL` also supported). | `http://127.0.0.1:8000/api` |
| `VITE_CSP_CONNECT_SRC` | Frontend / Backend | Optional space-separated extra `connect-src` origins injected at build/runtime into `Content-Security-Policy` (`*` rejected). | `""` |

### 2.3 Raw Data Inputs (`database_raw/`) & Seeded Fallbacks

Initialize the SQLite database schema and seed initial data from the repository root:

```bash
python -m backend.seed
```

**How `backend/seed.py` handles credentials, `database_raw/`, and fallbacks:**
- **User Accounts (Zero Hardcoded Passwords)**:
  - **Development / Non-Production**: Creates `admin` and `user`. Reads `SEED_ADMIN_PASSWORD` and `SEED_USER_PASSWORD`; if either is unset, generates a strong random password (`secrets.token_urlsafe(16)`) and prints it **once** to stdout.
  - **Production (`ENVIRONMENT=production`)**: Requires `SEED_ADMIN_PASSWORD` (exits with status `1` if missing) and **never** creates the demo `user` account.
- **Raw Seed Directory (`database_raw/`)**:
  - `database_raw/` is optional in fresh clones. Whenever `database_raw/`, `database_raw/weather.json`, or expected `dataset/*.csv` files (`dataset/Assam_Static_DEM_Features.csv`, `dataset/Assam_River_Features.csv`, `dataset/ASDMA_historical_flood_labels.csv`) are missing, `python -m backend.seed` logs and prints an explicit `WARNING` naming the **exact missing file path**.
  - **When `database_raw/weather.json` is present**: imports CWC station metadata directly from `database_raw/weather.json` and generates initial 7-day station trend readings.
  - **Fallback when `database_raw/weather.json` is absent**: automatically falls back to `backend/scrapers/cwc_snapshot_2026-07-28.json` (**91 active Assam CWC stations** with captured water-level readings out of **123** Assam CWC gauge entries), plus built-in seed tables in `backend/seed.py` for all **33 Assam districts** (`DISTRICTS_SEED`), **relief shelters** (`SHELTERS_SEED`), **hospitals** (`HOSPITALS_SEED`), and **historical flood events** (`FLOOD_EVENTS_SEED`).
  - Historical raw archives (`database_raw/asdma.7z` and `database_raw/data improved.zip`, when used offline by data maintainers) are already pre-extracted into versioned CSVs under `dataset/` and `ml/preprocessed_v2/`.

> [!TIP]
> To reset the local database cleanly, delete `backend/floodguard.db` and re-run `python -m backend.seed`.

### 2.4 (Optional) Start Redis for Multi-Worker Rate Limiting

For multi-worker deployments (`uvicorn backend.main:app --workers 4`), start the bundled Redis 7 container ([`docker-compose.yml`](../docker-compose.yml)):

```bash
docker compose up -d redis
```

Set `RATE_LIMIT_BACKEND=redis` and `REDIS_URL=redis://localhost:6379/0` in `.env`. If Redis becomes unreachable at startup or mid-flight, `backend/rate_limit.py` automatically degrades to `InMemoryRateLimiter` (never failing open) and reports `"rateLimiterDegraded": true` on `GET /api/health`.

### 2.5 Run the Backend API

```bash
uvicorn backend.main:app --reload --port 8000
```

- **API Base Endpoint**: `http://127.0.0.1:8000/api`
- **System Health & Rate-Limiter Status**: `http://127.0.0.1:8000/api/health`
- **ML Artifact & Calibration Status**: `http://127.0.0.1:8000/api/model/status`
- **Interactive Swagger / ReDoc**: `http://127.0.0.1:8000/docs` | `http://127.0.0.1:8000/redoc`

### 2.6 (Optional) Retrain the Canonical ML Artifact

The repository ships with a verified baseline artifact (`ml/artifacts/experimental_baseline.joblib`) and SHA-256 sidecar (`experimental_baseline.joblib.sha256`). To retrain from `ml/preprocessed_v2/` and regenerate the `.sha256` sidecar and metrics JSON:

```bash
python -m ml.train_from_preprocessed
```

### 2.7 Start the Frontend

In a second terminal:

```bash
npm ci
npm run dev
```

Open **`http://localhost:5173`**. For production reverse-proxy deployment with Tier `(i)` HTTP CSP and security headers, see [`docs/deploy/nginx.conf.example`](./deploy/nginx.conf.example).

---

## 🧪 Verification, Bundle Budgets & E2E Testing

```bash
# 1. Hermetic Backend & ML Pytest Suite (deterministic & randomized, strict sklearn version check)
.venv\Scripts\python.exe -m pytest backend/tests ml/tests -q -p no:randomly -W error::sklearn.exceptions.InconsistentVersionWarning
.venv\Scripts\python.exe -m pytest backend/tests ml/tests -q -p randomly -W error::sklearn.exceptions.InconsistentVersionWarning

# 2. Frontend Zero-Warning Lint, Production Build & Gzip Chunk Budgets
npx eslint . --max-warnings=0
npx vite build
npm run check:size

# 3. Dependency Security Audit & ExcelJS OOXML Round-Trip Verification
npm audit --omit=dev --audit-level=high
node e2e/check_npm_audit_allowlist.mjs
node e2e/verify_xlsx_export.mjs

# 4. Playwright Chromium Browser E2E Suites (install browser once via: python -m playwright install chromium)
.venv\Scripts\python.exe e2e/csp_smoke.py
.venv\Scripts\python.exe e2e/lazy_chunks_smoke.py
.venv\Scripts\python.exe e2e/storage_migration_smoke.py
```

---

## 🔍 Troubleshooting Guide

| Issue | Root Cause | Solution |
|---|---|---|
| **Frontend displays DEMO MODE banner** | `.env` has `VITE_USE_BACKEND=false` | Set `VITE_USE_BACKEND=true` in `.env` and start FastAPI on port `8000`. |
| **`SECRET_KEY` startup `ValueError`** | `ENVIRONMENT != development` with default or `< 32`-char `SECRET_KEY` | Generate a strong secret (`python -c "import secrets; print(secrets.token_urlsafe(32))"`) and set `SECRET_KEY` in `.env`. |
| **`CORS_ORIGINS` startup `ValueError` in cookie mode** | `AUTH_COOKIE_MODE=true` with `*` or empty `CORS_ORIGINS` | Configure explicit comma-separated origins (e.g. `https://floodpred.assam.gov.in`) in `CORS_ORIGINS`. |
| **`/api/health` shows `rateLimiterDegraded: true`** | `RATE_LIMIT_BACKEND=redis` cannot reach `REDIS_URL` | Start Redis via `docker compose up -d redis` (traffic remains protected per worker by `InMemoryRateLimiter` until Redis recovers). |
| **`[WARNING] Expected raw station seed file missing`** | `database_raw/weather.json` is absent locally | Expected in clean clones — `backend.seed` automatically falls back to `backend/scrapers/cwc_snapshot_2026-07-28.json` (91 active stations). |
| **`ModuleNotFoundError: No module named 'backend'`** | Command executed from inside a subfolder | Run all Python commands from the repository root (`python -m backend.seed`). |

---

## 📚 Related Documentation

- [README.md](../README.md) — Project overview, directory map, and quick start
- [docs/ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, `0.45`/`0.55` risk blend, auth modes, Redis limiter, and CSP matrix
- [docs/SECURITY.md](./SECURITY.md) — Dependency `npm audit` triage, `ExcelJS` migration, and `recharts@2.15.4` lifecycle governance
- [docs/API.md](./API.md) — Complete REST API reference and security headers
- [backend/README.md](../backend/README.md) — Backend service layout and hermetic test suite
- [ml/README.md](../ml/README.md) — ML feature engineering, Platt calibration, and empirical metrics
