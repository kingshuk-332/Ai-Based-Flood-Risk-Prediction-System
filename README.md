# 🌊 FloodGuard Assam — AI-Based Flood Risk Prediction & Early Warning System

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3-38BDF8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**FloodGuard Assam** is an intelligent, full-stack disaster management and flood forecasting platform designed to safeguard communities and empower disaster management authorities across Assam's 33 districts. The system aggregates real-time Central Water Commission (CWC) river gauge telemetry, NASA GPM IMERG precipitation data, Open-Meteo atmospheric and hydrological models, and historical ASDMA flood disaster records into actionable, explainable flood risk intelligence.

---

## 📑 Table of Contents

- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [Tech Stack](#-tech-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Quick Start](#-quick-start)
  - [⚡ 1-Click Launch (Windows)](#-1-click-launch-windows)
  - [💻 Manual Full Stack Setup](#-manual-full-stack-setup)
  - [🎨 Frontend-Only Mode](#-frontend-only-mode)
- [Demo Credentials](#-demo-credentials)
- [Testing & Quality Assurance](#-testing--quality-assurance)
- [Documentation Index](#-documentation-index)
- [License](#-license)

---

## 🌟 Key Features

- 🗺️ **Interactive GIS Flood Map**: Full spatial rendering of Assam's district boundaries and river systems (Brahmaputra, Barak, Subansiri, etc.) with real-time risk color coding (Safe, Moderate, High, Extreme) and CWC gauge overlays.
- 📊 **Real-Time Hydrometric Dashboard**: Live metrics tracking statewide precipitation, river gauge stage heights, flood probability indexes, and 7-day predictive trend charts.
- 🤖 **Explainable AI (XAI) Risk Engine**: `HistGradientBoostingClassifier` trained on 36 hydrometeorological signals with feature importance waterfalls and scenario simulation ("what-if" stress testing).
- 🚨 **Emergency Broadcast & Relief Coordination**: Instant multi-channel alert dispatch, flood relief camp locator, and hospital facility directory with bed capacity status.
- 📈 **Historical Flood Analytics**: 10-year multi-hazard archive (2015–2025) detailing human casualties, livestock impact, crop area inundation, and economic damage.
- 📄 **Multi-Format Reporting**: One-click PDF disaster summary generation and Excel telemetry export.
- 🌙 **Glassmorphism & Eco Theme**: Modern, responsive dark-mode interface with accessible typography and smooth micro-animations.

---

## 🏛️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            REACT FRONTEND (Vite)                            │
│  - React-Leaflet GIS Map (Assam Rivers, District Boundaries, CWC Gauges)   │
│  - Real-Time Hydrometric Dashboard & Dynamic Trend Charts (ApexCharts)      │
│  - Explainable AI (XAI) Risk Simulator & Risk Waterfall Analysis            │
│  - Emergency Alerts, Hospital/Shelter Routing & Multi-Format PDF/Excel Export│
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTP / JSON REST APIs
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          FASTAPI BACKEND SERVICE                            │
│  - Async SQLAlchemy ORM (`backend/models/`)                                 │
│  - JWT Authentication & RBAC (`admin` / `user`)                             │
│  - Heuristic & Physics-Informed Hydrological Risk Scoring (`backend/risk.py`)│
│  - Telemetric Proxy Services (`live_weather.py`, `live_river.py`)           │
└───────────────────┬─────────────────────────────────────┬───────────────────┘
                    │                                     │
                    ▼                                     ▼
┌──────────────────────────────────────┐  ┌───────────────────────────────────┐
│          SQLITE PERSISTENCE          │  │       MACHINE LEARNING ENGINE     │
│       (`backend/floodguard.db`)      │  │    (`ml/artifacts/*.joblib`)      │
│  - 33 Districts & Boundary Metadata  │  │  - HistGradientBoostingClassifier │
│  - 55+ CWC Monitoring Stations       │  │  - 36 Hydrometeorological Features│
│  - Historical Flood Events & Losses  │  │  - SMOTE Balanced (35% Positives) │
│  - Emergency Shelters & Hospitals    │  │  - Calibrated Rare-Event Scoring  │
└──────────────────────────────────────┘  └───────────────────────────────────┘
```

---

## 💻 Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 5, Tailwind CSS 3, Framer Motion, Lucide Icons |
| **Mapping & GIS** | Leaflet, React-Leaflet, Leaflet MarkerCluster, Turf.js |
| **Data Visualization**| ApexCharts, Recharts, React-ApexCharts |
| **Backend API** | FastAPI, Uvicorn, SQLAlchemy (Async), Pydantic v2 |
| **Database** | SQLite with `aiosqlite` async driver |
| **Machine Learning** | Scikit-Learn, Imbalanced-Learn (SMOTE), Pandas, NumPy, Joblib |
| **Authentication** | JWT (JSON Web Tokens), Bcrypt password hashing |

---

## 📂 Project Directory Structure

```
floodguard/
├── dataset/                  # Primary hydrometeorological & geospatial datasets
│   ├── ASDMA_historical_flood_labels.csv
│   ├── Assam_Rainfall_Combined_NASA_GPM_IMERG.csv
│   ├── Assam_River_Features.csv
│   ├── Assam_River_Historical.csv
│   ├── Assam_Static_DEM_Features.csv
│   ├── Assam_Weather_Historical.csv
│   └── assam_flood_ml_dataset.csv
├── backend/                  # FastAPI asynchronous backend application
│   ├── models/               # SQLAlchemy ORM models
│   ├── routers/              # Modular REST API endpoints
│   ├── schemas/              # Pydantic validation schemas
│   ├── scrapers/             # CWC station telemetry & ASDMA parsers
│   ├── services/             # Live weather and river telemetric proxies
│   ├── tests/                # Pytest unit & integration test suite
│   ├── config.py             # App settings & environment loader
│   ├── database.py           # Async DB session management
│   ├── main.py               # FastAPI application factory
│   ├── requirements.txt      # Backend Python dependencies
│   ├── risk.py               # Hydrological risk scoring logic
│   └── seed.py               # Complete DB seeder (districts, stations, users)
├── ml/                       # Machine learning pipeline & model serving
│   ├── artifacts/            # Serialized model (.joblib) & evaluation metrics
│   ├── preprocessed_v2/      # 36-feature temporally split train/val/test datasets
│   ├── tests/                # ML pipeline data quality & model test suite
│   ├── api.py                # Standalone ML prediction FastAPI service
│   ├── cli.py                # Command-line interface for ML tasks
│   ├── pipeline.py           # Feature engineering & leakage-safe transformation
│   ├── rebuild_preprocessed_with_extra_features.py # Dataset reconstruction
│   ├── requirements.txt      # ML Python dependencies
│   └── train_from_preprocessed.py # HistGradientBoosting training script
├── src/                      # React frontend application
│   ├── components/           # UI components (dashboard, map, xai, monitoring, layout)
│   ├── context/              # React context providers (AuthContext, LanguageContext)
│   ├── data/                 # Bundled mock data & GeoJSON boundaries
│   ├── hooks/                # Custom React hooks
│   ├── lib/                  # Export utilities (PDF/Excel) and helpers
│   ├── pages/                # Application route pages
│   ├── services/             # Frontend API client services
│   ├── theme/                # Theme tokens & glassmorphic styling
│   ├── App.jsx               # Main React router and layout
│   ├── index.css             # Tailwind design system & animations
│   └── main.jsx              # Application DOM entrypoint
├── docs/                     # Detailed project documentation
│   ├── API.md                # Comprehensive REST API reference manual
│   ├── ARCHITECTURE.md       # Full architectural specification
│   └── SETUP.md              # Consolidated setup & troubleshooting guide
├── backfill_open_meteo.py    # Open-Meteo historical backfill utility
├── check_label_consistency.py# Label quality & anomaly triage utility
├── run.bat                   # 1-Click Windows launcher script
├── start_app.ps1             # PowerShell launcher script
├── package.json              # Frontend dependencies and npm scripts
└── pytest.ini                # Pytest configuration
```

---

## 🚀 Quick Start

### ⚡ 1-Click Launch (Windows)

Simply double-click **[`run.bat`](./run.bat)** in the root folder. It will launch both the FastAPI backend (port 8000) and React frontend (port 5173), and open `http://localhost:5173` in your browser.

---

### 💻 Manual Full Stack Setup

#### 1. Setup Backend & Seed Database
```bash
# Create and activate virtual environment
python -m venv .venv
.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate

# Install backend dependencies
pip install -r backend/requirements.txt

# Configure environment
cp .env.example .env

# Initialize and seed database
python -m backend.seed

# Start backend server
uvicorn backend.main:app --reload --port 8000
```

#### 2. Start Frontend
In a new terminal:
```bash
npm install
npm run dev
```

Open **`http://localhost:5173`**.

---

### 🎨 Frontend-Only Mode

To run the UI immediately without Python or backend services:

```bash
npm install
cp .env.example .env
```
In `.env`, set `VITE_USE_BACKEND=false`, then execute:
```bash
npm run dev
```

---

## 🔑 Demo Credentials

| Role | Username | Password | Privileges |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | Full access: Emergency alerts broadcasting, administrative panels, system config, reports. |
| **Citizen / User** | `user` | `user123` | Operational access: Live dashboard, GIS flood map, prediction simulator, shelters, hospitals. |

---

## 🧪 Testing & Quality Assurance

### Run Backend & ML Automated Tests
```bash
.venv\Scripts\pytest backend/tests ml/tests
```

### Run Frontend Lint & Build
```bash
# Code style and syntax check
npm run lint

# Production bundle compilation
npm run build
```

---

## 📚 Documentation Index

- 📖 **[docs/SETUP.md](./docs/SETUP.md)**: In-depth setup instructions, environment variables reference, and troubleshooting guide.
- 🏗️ **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**: Complete system design, data flow, telemetry ingestion, and ML pipeline mechanics.
- 📡 **[docs/API.md](./docs/API.md)**: Full REST API documentation with endpoint schemas and example responses.
- 🌊 **[backend/README.md](./backend/README.md)**: Backend directory guide, ORM models, and router structure.
- 🤖 **[ml/README.md](./ml/README.md)**: Machine learning feature dictionary, SMOTE balancing details, and training instructions.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.
