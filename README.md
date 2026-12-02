# 🌊 FloodPred — AI-Based Flood Risk Prediction & Early Warning System

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3-38BDF8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**FloodPred Assam** is a full-stack flood monitoring, hydrological simulation, and early warning platform covering all 33 districts of Assam. It combines Central Water Commission (CWC) gauge snapshots, NASA GPM IMERG precipitation archives, Open-Meteo weather and river discharge ($m^3/s$) streams, and ASDMA historical flood records with an explainable, calibrated `HistGradientBoostingClassifier` (`EXPERIMENTAL`).

---

## 🌟 Key Features

- 🗺️ **Interactive GIS Flood Map**: Spatial rendering of Assam's 33 districts, major river basins (Brahmaputra, Barak, Subansiri, Jia Bharali, Kopili), and CWC monitoring gauges with 4-tier risk classification (`safe`, `moderate`, `high`, `extreme`).
- 📊 **Validated Live Hydrometric Telemetry**: Per-district TTL-cached Open-Meteo weather and river discharge ($m^3/s$) streams (`/api/predict/live/{district_id}`) with explicit `isLive` / `reason` provenance badges whenever fallback baselines are shown.
- 🤖 **Honest, Calibrated ML & Physics Blending**: SHA-256-verified `HistGradientBoostingClassifier` artifact (`ml/artifacts/experimental_baseline.joblib`) blended (`0.45` `mlFactor` + `0.55` `physicalFactor`) over `riverDischargeM3s`, `rainfall`, and `soilMoisture`, reporting `rawModelProbability`, `inputQuality`, `approximatedFeatures`, `warnings`, and `isMock`.
- 🔐 **Hardened Auth & Security**: Strict JWT `typ` separation (`access` vs. `password_reset`), single-use reset tokens with `password_changed_at` invalidation, per-`(IP, username)` rate limiting with `Retry-After`, `EmailStr` + regex input validation, HTML-escaped emails, and a strict `Content-Security-Policy` in `index.html`.
- ⚡ **Code-Split Frontend**: All 20 route pages lazy-loaded via `React.lazy`, dedicated Rollup vendor chunks, and on-demand dynamic `import('jspdf')` / `import('xlsx')` report generation.

---

## 💻 Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 5, Tailwind CSS 3, Framer Motion, Lucide Icons |
| **Mapping & GIS** | Leaflet, React-Leaflet, Leaflet MarkerCluster, Turf.js |
| **Data Visualization** | ApexCharts, Recharts, React-ApexCharts |
| **Backend API** | FastAPI, Uvicorn, SQLAlchemy 2 (Async), Pydantic v2, AnyIO |
| **Database** | SQLite (`backend/floodguard.db`) with `aiosqlite` & indexed readings |
| **Machine Learning** | Scikit-Learn (`1.9.1` pinned), Imbalanced-Learn, Pandas, NumPy, Joblib |
| **Security & CI** | JWT (`HS256`), Bcrypt, Strict CSP, Lockfiles (`requirements.lock`), GitHub Actions CI |

---

## 📂 Project Directory Structure

```
floodpred/
├── .github/workflows/ci.yml  # Automated lint, Vite build, and strict pytest CI
├── dataset/                  # Hydrometeorological, DEM, river & ASDMA CSV datasets
├── backend/                  # FastAPI asynchronous backend service
│   ├── models/               # SQLAlchemy ORM models (indexed WaterLevelReading, User)
│   ├── routers/              # Modular REST API routers (/api/*)
│   ├── schemas/              # Strict Pydantic v2 request/response schemas
│   ├── scrapers/             # CWC station snapshot & ASDMA historical status
│   ├── services/             # Validated TTL-cached weather/river proxies & safe SMTP
│   ├── tests/                # Hermetic pytest suite (temp SQLite DB guard)
│   ├── auth.py               # JWT typ enforcement & password_changed_at checks
│   ├── config.py             # Environment & SECRET_KEY security validator
│   ├── database.py           # Async engine, session factory & startup migrations
│   ├── main.py               # FastAPI application entry point (FloodPred Assam API)
│   ├── rate_limit.py         # Pluggable sliding-window rate limiter + Retry-After
│   ├── requirements.txt      # Direct backend runtime dependencies
│   ├── requirements.lock     # Exact pinned backend dependency closure
│   └── seed.py               # Environment-aware database seeder
├── ml/                       # Leakage-safe ML pipeline & canonical artifact loader
│   ├── artifacts/            # experimental_baseline.joblib + .sha256 + metrics JSON
│   ├── preprocessed_v2/      # Temporally split train/val/test datasets & district map
│   ├── tests/                # Calendar reindexing, leakage & calibration tests
│   ├── artifact.py           # SHA-256 verification, schema validation & LRU cache
│   ├── district.py           # Canonical 33-district normaliser
│   ├── pipeline.py           # Contiguous daily calendar feature engineering
│   ├── requirements.txt      # Direct ML runtime dependencies
│   ├── requirements.lock     # Exact pinned ML dependency closure
│   └── train_from_preprocessed.py # Sole canonical trainer & Platt calibrator
├── src/                      # React 18 SPA (lazy routes, FloodPred session migration)
├── docs/                     # Detailed architecture, API, and setup manuals
│   ├── API.md
│   ├── ARCHITECTURE.md
│   └── SETUP.md
├── CHANGELOG.md              # Release & audit-hardening behaviour/breaking changes
├── requirements-dev.txt      # Pinned test & development dependencies
└── package.json              # Frontend package manifest ("name": "floodpred")
```

---

## 🚀 Quick Start (Run From Repository Root)

### 1. Backend & ML Setup

```bash
python -m venv .venv
.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate

pip install -r backend/requirements.lock -r ml/requirements.lock -r requirements-dev.txt
cp .env.example .env

# Seed SQLite database (prints one-time random passwords in development if SEED_*_PASSWORD unset)
python -m backend.seed

# Start FastAPI server
uvicorn backend.main:app --reload --port 8000
```

### 2. Frontend Setup

```bash
npm ci
npm run dev
```

Open **`http://localhost:5173`**. To run offline UI simulation without FastAPI, explicitly set `VITE_USE_BACKEND=false` in `.env` (displays a **DEMO MODE** banner; dev demo accounts are stripped from production builds).

---

## 🧪 Testing & Quality Assurance

```bash
# Hermetic backend & ML tests (never touches backend/floodguard.db)
.venv\Scripts\python.exe -m pytest -q -W error::sklearn.exceptions.InconsistentVersionWarning

# Frontend zero-warning lint & code-split production build
npx eslint . --max-warnings=0
npx vite build
```

---

## 📚 Documentation Index

- 📖 **[docs/SETUP.md](./docs/SETUP.md)** — Environment variables, `database_raw/` fallbacks, and troubleshooting.
- 🏗️ **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** — `0.45`/`0.55` risk blend, off-season OOD note, `localStorage` JWT trade-off, and CSP design.
- 📡 **[docs/API.md](./docs/API.md)** — Full REST API contract (`riverDischargeM3s`, `inputQuality`, `isLive`, `422`/`503`/`429` responses).
- 📋 **[CHANGELOG.md](./CHANGELOG.md)** — Full list of hardening fixes and breaking changes.

---

## 📄 License

This project is licensed under the **MIT License** — see [LICENSE](./LICENSE) for details.
