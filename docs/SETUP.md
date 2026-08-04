# Setup Guide

FloodGuard Assam has three independent pieces. Run just the frontend for UI work, or all three for the full stack with real data.

| Part | Path | Stack | Required for |
|---|---|---|---|
| Frontend | `src/` | React 18 + Vite | Always |
| Backend API | `backend/` | FastAPI + SQLite | Real data, auth, persistence |
| ML | `ml/` | scikit-learn + FastAPI | Training and serving the prediction model |

---

## 1. Frontend only (fastest path, no Python)

```bash
npm install
cp .env.example .env
```

In `.env`, set:

```env
VITE_USE_BACKEND=false
```

```bash
npm run dev
```

The app runs at **http://localhost:5173** on bundled dummy data. Log in with `admin` / `admin123` or `user` / `user123`.

---

## 2. Full stack (frontend + backend + ML)

### 2.1 Backend environment

```bash
python -m venv .venv

# Windows
.venv\Scripts\Activate.ps1

# macOS / Linux
source .venv/bin/activate

pip install -r backend/requirements.txt
```

### 2.2 Configure environment variables

```bash
cp .env.example .env
```

Defaults work for local development. At minimum, change `SECRET_KEY` before deploying anywhere beyond your own machine.

| Variable | Scope | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | Frontend | Backend API base URL |
| `VITE_USE_BACKEND` | Frontend | `true` to use the FastAPI backend, `false` for bundled dummy data |
| `VITE_USE_ML_API` | Frontend | `true` to call `/api/predict`, `false` to mock the flood probability client-side |
| `SECRET_KEY` | Backend | JWT signing secret — change before any non-local deployment |
| `DATABASE_URL` | Backend | SQLAlchemy connection string |
| `CORS_ORIGINS` | Backend | Comma-separated list of allowed frontend origins |
| `FLOOD_MODEL_PATH` | Backend | Path to a trained model `.joblib` file for `/api/predict` |

### 2.3 Seed the database

```bash
python -m backend.seed
```

Creates `backend/floodguard.db` with demo users, districts, CWC monitoring stations, sensor readings, alerts, shelters, hospitals, and historical flood events. To load a real Central Water Commission (CWC) gauge-reading snapshot as part of seeding, see the ingestion notes in `backend/scrapers/cwc_scraper.py`.

If readings show as `0` after seeding, delete `backend/floodguard.db` and re-run `python -m backend.seed` for a fresh database.

### 2.4 Run the backend

```bash
uvicorn backend.main:app --reload --port 8000
```

- API base: `http://127.0.0.1:8000/api`
- Interactive docs (Swagger): `http://127.0.0.1:8000/docs`
- Alternative docs (ReDoc): `http://127.0.0.1:8000/redoc`
- Health check: `http://127.0.0.1:8000/api/health` — reports whether a trained model is loaded

### 2.5 (Optional) Train the ML model

Without this step, `/api/predict` still works but returns a clearly labelled deterministic fallback score, not a trained forecast.

```bash
pip install -r ml/requirements.txt
python -m ml.train_experimental_baseline
```

This writes an experimental Random Forest model to `ml/artifacts/`. It is trained on labels that still require ASDMA coverage verification — treat it as a demonstration artifact, not an operational model. To point the backend at it:

```bash
# Windows (PowerShell)
$env:FLOOD_MODEL_PATH = 'ml/artifacts/experimental_baseline.joblib'

# macOS / Linux
export FLOOD_MODEL_PATH=ml/artifacts/experimental_baseline.joblib

uvicorn backend.main:app --reload --port 8000
```

See [ml/README.md](../ml/README.md) for the full data-preparation and training pipeline, required input columns, and CLI usage.

### 2.6 Run the frontend against the real backend

In `.env`:

```env
VITE_USE_BACKEND=true
VITE_USE_ML_API=true
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```

```bash
npm install
npm run dev
```

---

## Running Both Services Day-to-Day

Two terminals:

```bash
# Terminal 1 — backend
source .venv/bin/activate      # Windows: .venv\Scripts\Activate.ps1
uvicorn backend.main:app --reload --port 8000

# Terminal 2 — frontend
npm run dev
```

Open **http://localhost:5173**. Without the backend running, the frontend falls back to demo data and shows a "backend unreachable" notice.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Frontend shows no data / network errors | Backend not running, or `VITE_API_BASE_URL` mismatched. Confirm `VITE_USE_BACKEND=true` and the backend is up on the same port. |
| CORS errors in the browser console | Add the frontend origin to `CORS_ORIGINS` in `.env` and restart the backend. |
| `/api/predict` returns `modelStatus: "mock_untrained"` | Expected until a model exists at `FLOOD_MODEL_PATH`. Train one (§2.5) or ignore for UI testing. |
| Login fails against the real backend | Run `python -m backend.seed` (§2.3) — demo accounts only exist in `dummyData.js` until the database is seeded. |
| `ModuleNotFoundError` running `uvicorn` | Run commands from the repository root, not from inside `backend/`, so the `backend` package resolves correctly. |
| River-gauge readings show as `0` after seeding | Delete `backend/floodguard.db` and re-run `python -m backend.seed`. |

## Related Documentation

- [README.md](../README.md) — project overview and features
- [docs/API.md](./API.md) — full REST API reference
- [docs/ARCHITECTURE.md](./ARCHITECTURE.md) — system design and known limitations
- [backend/README.md](../backend/README.md) — backend quick start
- [ml/README.md](../ml/README.md) — dataset requirements and training pipeline
