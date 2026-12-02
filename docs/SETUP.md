# 🛠️ Setup & Execution Guide

FloodPred is engineered as a decoupled, full-stack disaster management and flood forecasting application with three primary components:
1. **Frontend (`src/`)**: React 18 + Vite dashboard with route-level code splitting, Leaflet GIS mapping, dynamic risk charts, explainable AI breakdown, and dark glassmorphic styling.
2. **Backend API (`backend/`)**: FastAPI server providing asynchronous SQLite database persistence, JWT authentication, live weather/Open-Meteo river discharge proxies, and automated risk scoring.
3. **Machine Learning Engine (`ml/`)**: Scikit-Learn training and serving pipeline using temporal cross-validation, calibrated probabilities, and HistGradientBoosting on hydrometeorological features.

---

## 💻 Option 1: Step-by-Step Manual Setup

> [!IMPORTANT]
> Always execute backend and ML Python commands (`python -m backend.seed`, `uvicorn backend.main:app`, `pytest`) from the **repository root directory** so package imports and relative SQLite/artifact paths resolve consistently.

### 1. Explicit Frontend Demo Mode (Offline UI Testing Only)

By default, the frontend operates in **live backend mode** (`VITE_USE_BACKEND=true`). To test the UI offline without running FastAPI, you must explicitly opt into Demo Mode:

```bash
# 1. Install Node dependencies
npm ci

# 2. Configure environment
cp .env.example .env
```

In `.env`, explicitly set:
```env
VITE_USE_BACKEND=false
```

```bash
# 3. Start Vite dev server
npm run dev
```

When `VITE_USE_BACKEND=false`, the UI displays a prominent **DEMO MODE** banner. Demo accounts (`admin` / `user`) are restricted strictly to `import.meta.env.DEV` and are stripped completely from production builds (`npm run build`).

---

### 2. Full Stack Setup (Frontend + FastAPI Backend + ML)

#### 2.1 Backend Virtual Environment & Dependencies

```bash
# Create and activate Python virtual environment
python -m venv .venv

# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# Windows (Command Prompt)
.venv\Scripts\activate.bat
# macOS / Linux
source .venv/bin/activate

# Install backend & ML dependencies
pip install -r backend/requirements.txt -r ml/requirements.txt
```

#### 2.2 Environment Configuration

```bash
cp .env.example .env
```

Key environment settings in `.env` (see `.env.example` for the complete documented list):

| Variable | Target | Description | Default |
|---|---|---|---|
| `ENVIRONMENT` | Backend | Runtime mode (`development`, `staging`, `production`). Non-development enforces `SECRET_KEY >= 32` chars and disables demo `user` seeding. | `development` |
| `SECRET_KEY` | Backend | JWT signing secret (`>= 32` random chars required outside `development`). | Dev placeholder (logs warning) |
| `DATABASE_URL` | Backend | SQLAlchemy async database URL (run from repo root if relative). | `sqlite+aiosqlite:///backend/floodguard.db` |
| `CORS_ORIGINS` | Backend | Comma-separated allowed browser origins. | `http://localhost:5173,http://127.0.0.1:5173` |
| `TRUSTED_PROXIES` | Backend | Comma-separated proxy IPs trusted for `X-Forwarded-For`. | `""` |
| `ALLOW_MOCK_FALLBACK` | Backend | Permit mock heuristic prediction when ML artifact is missing/invalid (`false` returns HTTP 503). | `false` |
| `SEED_ADMIN_PASSWORD` | Backend | Admin password used by `python -m backend.seed` (required in `production`; random one-time password generated in dev if blank). | `""` |
| `SEED_USER_PASSWORD` | Backend | Demo `user` password in non-production (random one-time password generated if blank). | `""` |
| `FLOOD_MODEL_PATH` | Backend | Path to trained `.joblib` model artifact. | `ml/artifacts/experimental_baseline.joblib` |
| `DATABASE_RAW_DIR` | Backend | Directory containing optional raw seed inputs (`database_raw/`). | `database_raw` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_FROM` | Backend | Transactional SMTP configuration (simulated locally when `SMTP_HOST` is unset). | Unset / `587` |
| `FRONTEND_URL` | Backend | Base frontend URL used in password-reset links. | `http://localhost:5173` |
| `VITE_USE_BACKEND` | Frontend | Explicit backend toggle (`true` by default; `false` enables DEMO MODE). | `true` |
| `VITE_API_URL` | Frontend | REST API base URL (`VITE_API_BASE_URL` also supported). | `http://127.0.0.1:8000/api` |

#### 2.3 Raw Data Inputs (`database_raw/`) & Seeded Fallbacks

Initialize the SQLite database schema and seed initial data from the repository root:

```bash
python -m backend.seed
```

**How `backend/seed.py` handles `database_raw/` and fallbacks:**
- **User Accounts**:
  - In `development` / non-production: creates `admin` and `user`. Reads `SEED_ADMIN_PASSWORD` and `SEED_USER_PASSWORD`; if either is unset, generates a strong random password (`secrets.token_urlsafe(16)`) and prints it **once** to stdout.
  - In `production` (`ENVIRONMENT=production`): requires `SEED_ADMIN_PASSWORD` (exits with status `1` if missing) and **never** creates the demo `user` account.
- **Raw Seed Directory (`database_raw/`)**:
  - `database_raw/` is optional in fresh clones. Whenever `database_raw/`, `database_raw/weather.json`, or expected `dataset/*.csv` files (`dataset/Assam_Static_DEM_Features.csv`, `dataset/Assam_River_Features.csv`, `dataset/ASDMA_historical_flood_labels.csv`) are missing, `python -m backend.seed` logs and prints an explicit `WARNING` naming the **exact missing file path**.
  - **When `database_raw/weather.json` is present**: seeds CWC station metadata directly from `database_raw/weather.json` and generates initial 7-day station trend readings.
  - **Fallback when `database_raw/weather.json` is absent**: automatically falls back to `backend/scrapers/cwc_snapshot_2026-07-28.json` (captured snapshot of real Assam CWC gauge stations and water-level readings), plus built-in seed tables in `backend/seed.py` for all **33 Assam districts** (`DISTRICTS_SEED`), **relief shelters** (`SHELTERS_SEED`), **hospitals** (`HOSPITALS_SEED`), and **historical flood events** (`FLOOD_EVENTS_SEED`).
  - Historical raw archives (`database_raw/asdma.7z` and `database_raw/data improved.zip`, when used offline by data maintainers) are already pre-extracted into versioned CSVs under `dataset/` and `ml/preprocessed_v2/`.

> [!TIP]
> If you ever need to completely reset the database to a clean initial state, delete `backend/floodguard.db` and re-run `python -m backend.seed`.

#### 2.4 Run the Backend API

```bash
uvicorn backend.main:app --reload --port 8000
```

- **API Base Endpoint**: `http://127.0.0.1:8000/api`
- **Interactive Swagger Docs**: `http://127.0.0.1:8000/docs`
- **ReDoc Documentation**: `http://127.0.0.1:8000/redoc`
- **System Health**: `http://127.0.0.1:8000/api/health`
- **ML Model Status**: `http://127.0.0.1:8000/api/model/status`

#### 2.5 (Optional) Train or Retrain the ML Engine

The repository ships with a trained baseline artifact (`ml/artifacts/experimental_baseline.joblib`) and SHA-256 sidecar. To retrain from the preprocessed v2 dataset:

```bash
pip install -r ml/requirements.txt
python -m ml.train_from_preprocessed
```

#### 2.6 Start the Frontend

In a second terminal:

```bash
npm ci
npm run dev
```

Open **`http://localhost:5173`**.

---

## 🧪 Verification & Testing

### 1. Python Unit Tests

```bash
.venv\Scripts\python.exe -m pytest backend/tests ml/tests
```

### 2. Frontend Lint & Production Build

```bash
# Check code style with ESLint (zero warnings allowed)
npx eslint . --max-warnings=0

# Build code-split production bundle to dist/
npx vite build
```

---

## 🔍 Troubleshooting Guide

| Issue | Root Cause | Solution |
|---|---|---|
| **Frontend displays DEMO MODE banner** | `.env` has `VITE_USE_BACKEND=false` | Set `VITE_USE_BACKEND=true` in `.env` and start FastAPI on port 8000. |
| **`SECRET_KEY` startup `ValueError`** | `ENVIRONMENT != development` with default or `< 32`-char `SECRET_KEY` | Generate a strong secret (`python -c "import secrets; print(secrets.token_urlsafe(32))"`) and set `SECRET_KEY` in `.env`. |
| **`[WARNING] Expected raw station seed file missing`** | `database_raw/weather.json` is not present locally | Safe in local setups — `backend.seed` automatically falls back to `backend/scrapers/cwc_snapshot_2026-07-28.json`. Place `weather.json` in `database_raw/` only if importing custom station metadata. |
| **CORS policy errors in browser console** | Origin mismatch in CORS configuration | Add your frontend origin (e.g. `http://localhost:5173`) to `CORS_ORIGINS` in `.env` and restart uvicorn. |
| **`ModuleNotFoundError: No module named 'backend'`** | Command executed from inside subfolder | Execute Python commands from the repository root directory (e.g. `python -m backend.seed`). |

---

## 📚 Related Documentation

- [README.md](../README.md) — Master project overview & system capabilities
- [docs/ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, data flow, and ML pipeline design
- [docs/API.md](./API.md) — Complete REST API reference with request/response schemas
- [backend/README.md](../backend/README.md) — Backend architecture & route modules
- [ml/README.md](../ml/README.md) — ML feature engineering, dataset structure, and model metrics
