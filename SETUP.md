# Setup Guide — Frontend + Backend + ML

This project has three independent pieces. Run just the frontend for UI work, or all three for the full stack.

| Part | Path | Stack | Required for |
|---|---|---|---|
| Frontend | `/` (`src/`) | React 18 + Vite | Always |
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

App runs at **http://localhost:5173** on bundled dummy data. Login with `admin` / `admin123` or `user` / `user123`.

---

## 2. Full stack (frontend + backend + ML)

### 2.1 Backend environment

```bash
python -m venv .venv
# Windows:
.venv\Scripts\Activate.ps1
# macOS/Linux:
source .venv/bin/activate

pip install -r backend/requirements.txt
```

### 2.2 Configure environment variables

```bash
cp .env.example .env
```

Defaults work for local dev. At minimum, change `SECRET_KEY` before deploying anywhere beyond your machine.

### 2.3 Seed the database

```bash
python -m backend.seed
```

Creates `backend/floodguard.db` with demo users, 18 districts, CWC stations, sensor readings, alerts, shelters, hospitals, and historical flood events.

### 2.4 Run the backend

```bash
uvicorn backend.main:app --reload --port 8000
```

- API base: `http://127.0.0.1:8000/api`
- Interactive docs: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/api/health` (reports whether a trained model is loaded)

### 2.5 (Optional) Train the ML model

Without this step, `/api/predict` still works but returns a clearly labelled deterministic fallback score, not a trained forecast.

```bash
pip install -r ml/requirements.txt
python -m ml.train_experimental_baseline
```

This writes an experimental Random Forest to `ml/artifacts/`. It's trained on labels that still require ASDMA coverage verification — treat it as a demo artifact, not an operational model. To point the backend at it:

```bash
# Windows (PowerShell)
$env:FLOOD_MODEL_PATH = 'ml/artifacts/experimental_baseline.joblib'
# macOS/Linux
export FLOOD_MODEL_PATH=ml/artifacts/experimental_baseline.joblib

uvicorn backend.main:app --reload --port 8000
```

See [ml/README.md](./ml/README.md) for the full data-prep and training pipeline (leakage-safe rolling features, required columns, CLI usage).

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

## Troubleshooting

| Symptom | Fix |
|---|---|
| Frontend shows no data / network errors | Backend not running, or `VITE_API_BASE_URL` mismatched. Check `VITE_USE_BACKEND` is `true` and backend is up on the same port. |
| CORS errors in browser console | Add the frontend origin to `CORS_ORIGINS` in `.env` and restart the backend. |
| `/api/predict` returns `modelStatus: "mock_untrained"` | Expected until a model exists at `FLOOD_MODEL_PATH`. Train one (§2.5) or ignore for UI testing. |
| Login fails against real backend | Run `python -m backend.seed` (§2.3) — the demo accounts only exist in `dummyData.js` until the DB is seeded. |
| `ModuleNotFoundError` running uvicorn | Run commands from the repo root, not from inside `backend/`, so the `backend` package resolves. |

## Related docs

- [README.md](./README.md) — project overview, features, frontend structure
- [backend/README.md](./backend/README.md) — full API endpoint reference, auth details
- [ml/README.md](./ml/README.md) — dataset requirements, training pipeline, CLI
