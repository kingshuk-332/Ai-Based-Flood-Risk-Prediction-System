# FloodGuard Assam

**AI-Based Flood Risk Prediction & Early Warning System for Assam**

FloodGuard Assam is a disaster-management platform that surfaces rainfall, river-gauge, and weather data for Assam's districts, and turns it into an interpretable flood-risk signal. It is built for district authorities, disaster-management agencies, and the public, and ships as three independent, composable parts: a React dashboard, a FastAPI backend, and an ML training/serving scaffold.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3-38BDF8?logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Quick Start](#quick-start)
- [Full Stack Setup](#full-stack-setup)
- [Demo Credentials](#demo-credentials)
- [Data & Model Honesty Notice](#data--model-honesty-notice)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)
- [Team](#team)

---

## Overview

The system has three layers, each of which can run independently:

| Layer | Path | Stack | Purpose |
|---|---|---|---|
| **Frontend** | `src/` | React 18 + Vite | Dashboard, map, prediction UI, alerts, reports |
| **Backend** | `backend/` | FastAPI + SQLite | REST API, auth, persistence, ML integration |
| **ML** | `ml/` | scikit-learn + FastAPI | Data prep, model training, standalone prediction API |

The frontend can be run entirely on bundled dummy data with no backend at all — useful for UI work and demos — or pointed at the real FastAPI backend for persistent, real data.

## Features

- **Live Dashboard** — real-time rainfall, river water level, flood probability, and weather cards with trend charts
- **Interactive Flood Map** — Assam districts color-coded Safe → Moderate → High → Extreme, with hover tooltips and drill-through details
- **AI Prediction Panel** — adjustable inputs (rainfall, river level, humidity, temperature, soil moisture, forecast rainfall) returning a flood probability, risk category, confidence score, and recommendation
- **District Details** — population, elevation, river, historical flood events, nearby shelters/hospitals, risk trend
- **Historical Analysis** — flood frequency, rainfall comparison, affected population, economic loss, and timeline views
- **Authentication & Roles** — Admin (full access) and Regular User (monitoring/prediction access), JWT-backed when running against the real backend
- **Emergency Alerts** — severity-grouped alerts with share, PDF export, and notify actions
- **Reports** — PDF/Excel export, print, and share
- **Dark mode**, responsive layout, and a consistent glassmorphism design language

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend framework | React 18 + Vite |
| Styling | Tailwind CSS |
| Routing | React Router v6 |
| Maps | React Leaflet |
| Charts | Recharts / ApexCharts |
| Animation | Framer Motion |
| Backend | FastAPI, SQLAlchemy (async), SQLite |
| Auth | JWT |
| ML | scikit-learn, pandas, joblib |

## Project Structure

```
flood-guard-assam/
├── src/                    # React frontend
│   ├── components/         # dashboard, monitoring, layout, common, auth
│   ├── context/            # Auth + Language context providers
│   ├── data/                # bundled dummy data, static geo/reference data
│   ├── hooks/                # data-fetching and utility hooks
│   ├── pages/                # one file per route
│   └── services/            # API clients
├── backend/                 # FastAPI service
│   ├── models/                # SQLAlchemy models
│   ├── routers/                # API route modules
│   ├── schemas/                # Pydantic request/response schemas
│   └── scrapers/                # CWC / ASDMA data ingestion
├── ml/                       # Training pipeline + model-serving API
│   ├── artifacts/                 # trained models and metrics
│   └── preprocessed*/              # prepared train/val/test splits
├── dataset/                   # raw and preprocessed source data
└── docs/                       # extended documentation (this folder's sibling)
```

## Quick Start

### ⚡ 1-Click Launch (Windows)
Double-click **[`run.bat`](./run.bat)** in the project root.
It will automatically detect Python and Node.exe on your machine, launch the FastAPI backend (Port 8000) and React frontend (Port 5173), and open your browser to **http://localhost:5173**.

---

### 💻 Manual Command Setup

**Frontend only (no Python required — bundled dummy data):**
```bash
git clone https://github.com/Software-destroyer/flood-guard-assam.git
cd flood-guard-assam
npm install
cp .env.example .env
npm run dev
```

The app runs at **http://localhost:5173**.

```bash
npm run build     # production build → dist/
npm run preview   # preview the production build locally
npm run lint      # run ESLint
```

## Full Stack Setup

For real data, persistence, authentication, and the ML prediction pipeline, see **[SETUP.md](./SETUP.md)**. In short:

```bash
python -m venv .venv
.venv\Scripts\activate          # Windows (or source .venv/bin/activate on Linux/Mac)
pip install -r backend/requirements.txt
cp .env.example .env
python -m backend.seed
uvicorn backend.main:app --reload --port 8000
```

Then set `VITE_USE_BACKEND=true` in `.env` and run `npm run dev` in a second terminal.

- API base: `http://127.0.0.1:8000/api`
- Interactive docs: `http://127.0.0.1:8000/docs`
- Full endpoint reference: **[backend/README.md](./backend/README.md)**

## Demo Credentials

| Role | Username | Password | Access |
|---|---|---|---|
| Admin | `admin` | `admin123` | Everything, including Reports and Settings |
| Regular User | `user` | `user123` | Dashboard, Flood Map, Predictions, Historical Data, Alerts |

These work out of the box against bundled dummy data. Against the real backend, run `python -m backend.seed` first to create the same accounts in the database. New sign-ups are always created as Regular Users; only an existing admin can grant admin access.

## Data & Model Honesty Notice

This project is transparent about the maturity of its data and models:

- Until a trained model is present at `FLOOD_MODEL_PATH`, `POST /api/predict` returns a clearly labelled deterministic fallback score — never presented as a verified forecast.
- The bundled experimental Random Forest baseline (`ml/train_experimental_baseline.py`) is trained on labels that still require ASDMA coverage verification and is a demonstration artifact, not an operational model.
- River-gauge data ingested via `backend/scrapers/cwc_scraper.py` is a **point-in-time snapshot**, not a continuously live feed — India's CWC flood portal has no public API. Only 18 of Assam's ~35 districts have a station that maps cleanly; the rest use a rainfall-only heuristic.

See **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** and **[ml/README.md](./ml/README.md)** for details and the path to making these components production-grade.

## Documentation

| Document | Contents |
|---|---|
| [SETUP.md](./SETUP.md) | Full local setup: frontend, backend, ML, environment variables, troubleshooting |
| [START_HERE.md](./START_HERE.md) | Getting started guide for new developers |
| [backend/README.md](./backend/README.md) | Backend-specific quick start and API endpoint details |
| [ml/README.md](./ml/README.md) | Dataset requirements, training pipeline, CLI |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | How to propose changes and submit PRs |
| [CHANGELOG.md](./CHANGELOG.md) | Version history |

## Contributing

Contributions are welcome — see **[CONTRIBUTING.md](./CONTRIBUTING.md)** for guidelines, coding conventions, and the PR process.

## License

Released under the **MIT License** — see [LICENSE](./LICENSE). Free to use for academic, research, and government disaster-management purposes.

## Team

Developed by **Team FloodGuard** as an AI-based flood risk prediction and early warning system for Assam.
