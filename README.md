# 🌊 FloodPred — AI-Based Flood Risk Prediction & Early Warning System

[![CI](https://github.com/kingshuk-332/Ai-Based-Flood-Risk-Prediction-System/actions/workflows/ci.yml/badge.svg)](https://github.com/kingshuk-332/Ai-Based-Flood-Risk-Prediction-System/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Node](https://img.shields.io/badge/Node.js-22_LTS-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://reactjs.org/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3-38BDF8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**FloodPred Assam** is a full-stack flood monitoring, hydrological simulation, and early warning platform covering all 33 districts of Assam. It combines Central Water Commission (CWC) gauge snapshots, NASA GPM IMERG precipitation archives, Open-Meteo weather and river discharge ($m^3/s$) streams, and ASDMA historical flood records with an explainable, Platt-calibrated `HistGradientBoostingClassifier` (`EXPERIMENTAL`).

---

## 📑 Table of Contents

- [Screenshots](#-screenshots)
- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Quick Start](#-quick-start-run-from-repository-root)
- [Testing, Bundle Budgets & E2E Verification](#-testing-bundle-budgets--e2e-verification)
- [Documentation Index](#-documentation-index)
- [License](#-license)

---

## 📸 Screenshots

Verified captures from the running FastAPI + React 18 application under strict zero-`'unsafe-inline'` CSP (`docs/verification/csp/`):

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/verification/csp/01_landing.png" alt="FloodPred Landing Page" width="100%" /><br />
      <sub><b>Landing Page</b> — Platform overview & monitored catchment KPIs</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/verification/csp/03_dashboard.png" alt="Disaster Management Dashboard" width="100%" /><br />
      <sub><b>Hydrometric Dashboard</b> — Real-time metrics, Assam matrix & disaster bulletins</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/verification/csp/04_flood_map.png" alt="Interactive GIS Flood Risk Map" width="100%" /><br />
      <sub><b>Interactive GIS Flood Map</b> — 33 districts, river basins & 4-tier risk badges</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/verification/csp/11_predictions.png" alt="AI Flood Prediction & ML Inference Engine" width="100%" /><br />
      <sub><b>AI Flood Prediction Simulator</b> — Calibrated ML + physical stress blend</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/verification/csp/07_river_levels.png" alt="River Water Level Stations" width="100%" /><br />
      <sub><b>River Water Level Stations</b> — Open-Meteo discharge & CWC danger marks</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/verification/csp/08_historical.png" alt="Historical Flood Analysis" width="100%" /><br />
      <sub><b>Historical Flood Analysis</b> — Multi-year ASDMA disaster timeline & impact</sub>
    </td>
  </tr>
</table>

---

## 🌟 Key Features

- 🗺️ **Interactive GIS Flood Map**: Spatial rendering of Assam's 33 districts, major river basins (Brahmaputra, Barak, Subansiri, Jia Bharali, Kopili), and 91 active CWC monitoring gauges with 4-tier risk classification (`safe`, `moderate`, `high`, `extreme`).
- 📊 **Validated Live Hydrometric Telemetry**: Per-district 5-minute TTL-cached Open-Meteo weather and river discharge ($m^3/s$) streams (`/api/predict/live/{district_id}`) with explicit `isLive` / `reason` provenance badges whenever fallback baselines are shown.
- 🤖 **Honest, Calibrated ML & Physics Blending**: SHA-256-verified, sigmoid Platt-calibrated `HistGradientBoostingClassifier` (`ml/artifacts/experimental_baseline.joblib`, status `EXPERIMENTAL`) blended (`0.45` `mlFactor` + `0.55` `physicalFactor`) over `riverDischargeM3s`, `rainfall`, and `soilMoisture`, reporting `rawModelProbability`, `inputQuality`, `approximatedFeatures`, `warnings`, and `isMock`.
- 🔐 **Hardened Auth, Rate Limiting & Zero-`'unsafe-inline'` CSP**: Strict JWT `typ` separation (`access` vs. `password_reset`), opt-in `HttpOnly` cookie session mode (`AUTH_COOKIE_MODE=true`) with constant-time double-submit `X-CSRF-Token` validation and `POST /api/auth/logout`, single-use reset tokens, atomic Redis Lua (`ZSET`) multi-worker rate limiting with automatic in-memory fallback, HTML-escaped transactional emails, and Tier `(i)` build-time `Content-Security-Policy` (`style-src 'self' https://fonts.googleapis.com; style-src-elem 'self' https://fonts.googleapis.com; style-src-attr 'none'`) + `SecurityHeadersMiddleware`.
- ⚡ **Budget-Gated Code-Split Frontend**: All 20 route pages lazy-loaded via `React.lazy` + `ChunkErrorBoundary`, isolated Rollup vendor chunks (`vendor-exceljs`, `vendor-apexcharts`, `recharts`, `export-pdf`, `leaflet`, `react`) enforced by `npm run check:size`, and on-demand dynamic `import('exceljs')` / `import('jspdf')` report exports (`0` `npm audit` vulnerabilities).

---

## 💻 Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, Node.js `22` LTS (`.nvmrc`), Tailwind CSS 3, Framer Motion, Lucide Icons |
| **Mapping & GIS** | Leaflet, React-Leaflet, Turf.js |
| **Charts & Exports** | ApexCharts (`injectStyleSheet: false` + static CSS), Recharts (`2.15.4` pinned), ExcelJS (`exceljs`, lazy `.xlsx` export), jsPDF (`jspdf`, lazy `.pdf` export) |
| **Backend API** | Python `3.12` (`.python-version`), FastAPI, Uvicorn, SQLAlchemy 2 (Async), Pydantic v2, AnyIO |
| **Database & Rate Limiting** | SQLite (`backend/floodguard.db`, `aiosqlite`, indexed time-series readings); optional Redis 7 (`docker-compose.yml`) atomic Lua `ZSET` rate-limiting backend with automatic memory fallback |
| **Machine Learning** | Scikit-Learn (`1.9.1` pinned), Platt-calibrated `HistGradientBoostingClassifier` (`FrozenEstimator`, `EXPERIMENTAL`), Imbalanced-Learn, Pandas, NumPy, Joblib + `.sha256` sidecar verification |
| **Security, E2E & CI** | JWT / opt-in `HttpOnly` Cookie + CSRF, Tier `(i)` CSP + `SecurityHeadersMiddleware`, universal PEP 508 `.lock` files, Playwright Chromium E2E suite (`e2e/`), GitHub Actions Ubuntu + Windows CI, Dependabot & monthly security audit |

---

## 📂 Project Directory Structure

```
floodpred/
├── .github/
│   ├── dependabot.yml                # Weekly npm security updates (ignores recharts >= 3.0.0 major)
│   └── workflows/
│       ├── ci.yml                    # Ubuntu + Windows pytest matrix, build, size & Playwright E2E CI
│       └── security-audit.yml        # Monthly scheduled + dispatch npm audit & allow-list gate
├── backend/                          # FastAPI asynchronous backend service
│   ├── models/                       # SQLAlchemy ORM models (indexed WaterLevelReading, User, District)
│   ├── routers/                      # Modular REST API routers (/api/*)
│   ├── schemas/                      # Strict Pydantic v2 request/response schemas
│   ├── scrapers/                     # CWC 123-gauge snapshot (91 active) & ASDMA historical status
│   ├── services/                     # Validated TTL-cached weather/river proxies & safe SMTP
│   ├── tests/                        # Hermetic pytest suite (conftest.py temp SQLite DB guard)
│   ├── auth.py                       # JWT typ enforcement, cookies, CSRF & password_changed_at checks
│   ├── config.py                     # Environment, SECRET_KEY, CORS & rate-limit settings validator
│   ├── database.py                   # Async engine, session factory & idempotent startup migrations
│   ├── main.py                       # FastAPI application entry point (FloodPred Assam API)
│   ├── rate_limit.py                 # Pluggable InMemory + Redis Lua ZSET sliding-window rate limiter
│   ├── requirements.txt              # Direct backend runtime dependencies
│   ├── requirements.lock             # Universal PEP 508 pinned backend dependency closure
│   ├── security_headers.py           # HTTP Content-Security-Policy & security headers middleware
│   └── seed.py                       # Environment-aware database seeder (no hardcoded passwords)
├── ml/                               # Leakage-safe ML pipeline & canonical artifact loader
│   ├── artifacts/                    # experimental_baseline.joblib + .sha256 + metrics JSON
│   ├── preprocessed_v2/              # Temporally split train/val/test datasets & district mapping
│   ├── tests/                        # Daily calendar reindexing, leakage & Platt calibration tests
│   ├── artifact.py                   # Constant-time SHA-256 verification, schema v1.0 & LRU cache
│   ├── district.py                   # Canonical 33-district normaliser (slugs, names & CWC aliases)
│   ├── pipeline.py                   # Contiguous daily calendar (freq="D") feature engineering
│   ├── requirements.txt              # Direct ML runtime dependencies
│   ├── requirements.lock             # Universal PEP 508 pinned ML dependency closure
│   └── train_from_preprocessed.py    # Sole canonical trainer & FrozenEstimator Platt calibrator
├── src/                              # React 18 SPA (20 lazy routes, ChunkErrorBoundary, session migration)
├── e2e/                              # Playwright Chromium E2E (CSP, lazy chunks, storage, ExcelJS, Redis)
├── scripts/
│   ├── check-bundle-size.mjs         # Enforces gzip bundle budgets & modulepreload exclusions
│   └── csp-policy.mjs                # Shared build/dev Content-Security-Policy directive builder
├── dataset/                          # Hydrometeorological, DEM, river & ASDMA CSV datasets
├── docs/
│   ├── deploy/nginx.conf.example     # Production Nginx reverse-proxy & CSP Tier (i) configuration
│   ├── verification/                 # Empirical CSP, bundle network/treemap & Recharts audit proofs
│   ├── API.md                        # Complete REST API & security header specification
│   ├── ARCHITECTURE.md               # Risk blend, dual auth modes, Redis Lua limiter & CSP matrix
│   ├── SECURITY.md                   # npm audit triage, ExcelJS migration & Recharts governance
│   └── SETUP.md                      # Environment variables, Redis, database_raw/ & troubleshooting
├── .nvmrc                            # Standardized Node.js 22 LTS version pin
├── .python-version                   # Standardized Python 3.12 version pin
├── bundle-baseline.json              # Baseline chunk sizes & gzip budgets for npm run check:size
├── CHANGELOG.md                      # Release & audit-hardening behaviour/breaking changes
├── CONTRIBUTING.md                   # Contribution workflow, CI gates & ML artifact governance
├── docker-compose.yml                # Optional Redis 7 service for multi-worker rate limiting
├── package.json                      # Frontend manifest ("name": "floodpred")
├── requirements-dev.txt              # Direct test, lint & Playwright E2E dependencies
└── requirements-dev.lock             # Universal PEP 508 pinned dev/test dependency closure
```

---

## 🚀 Quick Start (Run From Repository Root)

> **Standardized Runtimes**: **Python `3.12`** (pinned in [`.python-version`](./.python-version)) and **Node.js `22` LTS** (pinned in [`.nvmrc`](./.nvmrc)). Python `3.13` is also supported for local development.

### 1. Backend & ML Setup

```bash
python -m venv .venv
.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate

pip install -r backend/requirements.lock -r ml/requirements.lock -r requirements-dev.lock
pip check
cp .env.example .env

# Seed SQLite database (generates & prints one-time random passwords in dev when SEED_*_PASSWORD unset)
python -m backend.seed

# (Optional) Start Redis 7 for multi-worker rate limiting (RATE_LIMIT_BACKEND=redis)
docker compose up -d redis

# Start FastAPI server
uvicorn backend.main:app --reload --port 8000
```

### 2. Frontend Setup

```bash
npm ci
npm run dev
```

Open **`http://localhost:5173`**.

### 3. Seed Credentials, Session Modes & Explicit Demo Mode

- **Zero Hardcoded Passwords (`SEED_ADMIN_PASSWORD` / `SEED_USER_PASSWORD`)**: `python -m backend.seed` never seeds static `admin123` / `user123` credentials.
  - **Development (`ENVIRONMENT=development`)**: If `SEED_ADMIN_PASSWORD` or `SEED_USER_PASSWORD` is left blank in `.env`, `backend.seed` generates strong one-time random passwords (`secrets.token_urlsafe(16)`) for `admin` and `user` and prints them **once** to stdout.
  - **Production (`ENVIRONMENT=production`)**: `SEED_ADMIN_PASSWORD` is mandatory (exits `1` if unset), `SECRET_KEY` must be a non-default secret `>= 32` characters, and the demo `user` account is **never** created.
- **Session Transport (`AUTH_COOKIE_MODE`)**: Defaults to Bearer JWT in `localStorage["floodpred_auth"]` (`AUTH_COOKIE_MODE=false`, with automatic one-time migration from legacy `floodguard_auth`). Set `AUTH_COOKIE_MODE=true` and `VITE_AUTH_COOKIE_MODE=true` (with explicit `CORS_ORIGINS`) to switch to `HttpOnly` `floodpred_session` cookies + double-submit `X-CSRF-Token` protection.
- **Explicit Offline Demo Mode (`VITE_USE_BACKEND=false`)**: The frontend connects to FastAPI by default (`VITE_USE_BACKEND=true`). Setting `VITE_USE_BACKEND=false` in `.env` enables offline UI simulation with a prominent **DEMO MODE** banner; client-side dev demo accounts exist solely under `import.meta.env.DEV` and are stripped completely from production bundles (`npx vite build`).

---

## 🧪 Testing, Bundle Budgets & E2E Verification

```bash
# 1. Hermetic backend & ML tests (never creates or modifies backend/floodguard.db)
.venv\Scripts\python.exe -m pytest -q -p no:randomly -W error::sklearn.exceptions.InconsistentVersionWarning

# 2. Frontend zero-warning lint, production build & gzip chunk budget gate
npx eslint . --max-warnings=0
npx vite build
npm run check:size

# 3. Supply-chain audit & ExcelJS OOXML round-trip check
npm audit --omit=dev --audit-level=high
node e2e/check_npm_audit_allowlist.mjs
node e2e/verify_xlsx_export.mjs

# 4. Headless Playwright Chromium E2E smoke suites (CSP Tier (i), lazy chunks & session migration)
.venv\Scripts\python.exe e2e/csp_smoke.py
.venv\Scripts\python.exe e2e/lazy_chunks_smoke.py
.venv\Scripts\python.exe e2e/storage_migration_smoke.py
```

---

## 📚 Documentation Index

- 📖 **[docs/SETUP.md](./docs/SETUP.md)** — Runtimes, `.lock` installation, Redis setup, `database_raw/` fallbacks, and troubleshooting.
- 🏗️ **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** — `0.45`/`0.55` risk blend, off-season OOD note, Bearer vs. `HttpOnly` cookie + CSRF modes, Redis Lua rate limiting, and Tier `(i)` CSP directive matrix.
- 🔒 **[docs/SECURITY.md](./docs/SECURITY.md)** — Dependency `npm audit` triage, `xlsx` -> `exceljs` remediation, and `recharts@2.15.4` lifecycle governance.
- 📡 **[docs/API.md](./docs/API.md)** — Full REST API contract (`riverDischargeM3s`, `inputQuality`, `isLive`, `/api/auth/logout`, `/api/health`, `422`/`503`/`429` responses).
- ⚙️ **[backend/README.md](./backend/README.md)** — FastAPI backend guide, ORM models, auth modes, Redis Lua rate limiting, and hermetic tests.
- 🤖 **[ml/README.md](./ml/README.md)** — ML pipeline architecture, 36-feature dictionary, Platt calibration, SHA-256 verification, and `EXPERIMENTAL` metrics.
- 🤝 **[CONTRIBUTING.md](./CONTRIBUTING.md)** — Contributor workflow, required CI gates, and ML artifact governance.
- 📋 **[CHANGELOG.md](./CHANGELOG.md)** — Full history of `B1`–`B20`, `R1`–`R5`, and `S1`–`S3` hardening changes.

---

## 📄 License

This project is licensed under the **MIT License** — see [LICENSE](./LICENSE) for details.
