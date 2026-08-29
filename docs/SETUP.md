# 🛠️ Setup & Execution Guide

FloodGuard Assam is engineered as a decoupled, full-stack disaster management and flood forecasting application with three primary components:
1. **Frontend (`src/`)**: React 18 + Vite dashboard with Leaflet GIS mapping, dynamic risk charts, explainable AI breakdown, and dark glassmorphic styling.
2. **Backend API (`backend/`)**: FastAPI server providing asynchronous SQLite database persistence, JWT authentication, live weather/CWC river station proxies, and automated risk scoring.
3. **Machine Learning Engine (`ml/`)**: Scikit-Learn training and serving pipeline using temporal cross-validation, SMOTE balancing, and HistGradientBoosting on 36 hydrometeorological features.

---

## ⚡ Option 1: 1-Click Launch (Windows)

For the quickest local development startup on Windows:

1. Double-click **[`run.bat`](../run.bat)** (or execute `.\start_app.ps1` in PowerShell).
2. The launcher automatically detects your Python environment and Node.js installation, launches the FastAPI backend on port `8000`, starts the Vite frontend dev server on port `5173`, and opens `http://localhost:5173` in your default browser.

---

## 💻 Option 2: Step-by-Step Manual Setup

### 1. Frontend-Only Mode (Fast UI Testing)

If you only want to work on the UI using bundled mock/dummy data without running Python:

```bash
# 1. Install Node dependencies
npm install

# 2. Configure environment
cp .env.example .env
```

In `.env`, set:
```env
VITE_USE_BACKEND=false
```

```bash
# 3. Start Vite dev server
npm run dev
```

Open **`http://localhost:5173`**. Use default credentials:
- **Admin**: `admin` / `admin123`
- **Citizen / User**: `user` / `user123`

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

# Install backend dependencies
pip install -r backend/requirements.txt
```

#### 2.2 Environment Configuration

```bash
cp .env.example .env
```

Key environment settings in `.env`:

| Variable | Target | Description | Default |
|---|---|---|---|
| `VITE_USE_BACKEND` | Frontend | Connect frontend to live FastAPI backend | `true` |
| `VITE_USE_ML_API` | Frontend | Enable live AI model predictions | `true` |
| `VITE_API_BASE_URL` | Frontend | REST API base URL | `http://127.0.0.1:8000/api` |
| `SECRET_KEY` | Backend | JWT signing secret key | (Change for production) |
| `DATABASE_URL` | Backend | SQLAlchemy async database connection | `sqlite+aiosqlite:///backend/floodguard.db` |
| `CORS_ORIGINS` | Backend | Allowed CORS origins for frontend | `http://localhost:5173,http://127.0.0.1:5173` |
| `FLOOD_MODEL_PATH` | Backend | Path to trained `.joblib` model artifact | `ml/artifacts/experimental_baseline.joblib` |

#### 2.3 Database Initialization & Seeding

Initialize the SQLite database schema and seed all 33 Assam districts, 55+ CWC river gauge stations, hospital/shelter facility locations, historical flood disaster records, and default user accounts:

```bash
python -m backend.seed
```

> [!TIP]
> If you ever need to completely reset the database to a clean initial state, simply delete `backend/floodguard.db` and re-run `python -m backend.seed`.

#### 2.4 Run the Backend API

```bash
uvicorn backend.main:app --reload --port 8000
```

- **API Base Endpoint**: `http://127.0.0.1:8000/api`
- **Interactive Swagger Docs**: `http://127.0.0.1:8000/docs`
- **ReDoc Documentation**: `http://127.0.0.1:8000/redoc`
- **System Health & Model Status**: `http://127.0.0.1:8000/api/health`

#### 2.5 (Optional) Train or Retrain the ML Engine

The backend ships with a pre-trained verified baseline artifact (`ml/artifacts/experimental_baseline.joblib`). If you want to train from the preprocessed v2 dataset:

```bash
pip install -r ml/requirements.txt
python -m ml.train_from_preprocessed
```

This trains the `HistGradientBoostingClassifier` on the temporal train split (2015–2021) with SMOTE balancing, validates against 2022–2023, tests on 2024–2025, and updates the artifact in `ml/artifacts/`.

#### 2.6 Start the Frontend

In a second terminal:

```bash
npm install
npm run dev
```

Open **`http://localhost:5173`**.

---

## 🧪 Verification & Testing

### 1. Python Unit Tests

Run the full automated test suite covering authentication, prediction endpoints, system configuration, and data pipelines:

```bash
.venv\Scripts\pytest backend/tests ml/tests
```

### 2. Frontend Lint & Production Build

```bash
# Check code style with ESLint
npm run lint

# Build production bundle to dist/
npm run build

# Preview production build locally
npm run preview
```

---

## 🔍 Troubleshooting Guide

| Issue | Root Cause | Solution |
|---|---|---|
| **Frontend displays fallback demo data** | Backend is offline or `VITE_USE_BACKEND=false` | Ensure backend is running on port 8000 and `.env` has `VITE_USE_BACKEND=true`. |
| **CORS policy errors in browser console** | Origin mismatch in CORS configuration | Add your frontend origin (e.g. `http://localhost:5173`) to `CORS_ORIGINS` in `.env` and restart uvicorn. |
| **Database returns 0 readings or missing stations** | Existing unseeded database file | Delete `backend/floodguard.db` and execute `python -m backend.seed`. |
| **`ModuleNotFoundError: No module named 'backend'`** | Command executed from inside subfolder | Execute Python commands from the repository root directory (e.g. `python -m backend.seed`). |
| **Login fails with credentials** | Database not seeded with default users | Execute `python -m backend.seed` to create the default `admin` and `user` accounts. |

---

## 📚 Related Documentation

- [README.md](../README.md) — Master project overview & system capabilities
- [docs/ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, data flow, and ML pipeline design
- [docs/API.md](./API.md) — Complete REST API reference with request/response schemas
- [backend/README.md](../backend/README.md) — Backend architecture & route modules
- [ml/README.md](../ml/README.md) — ML feature engineering, dataset structure, and model metrics
