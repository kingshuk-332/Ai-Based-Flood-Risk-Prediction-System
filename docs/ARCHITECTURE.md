# 🏛️ System Architecture Specification

## 1. High-Level Architecture Overview

FloodGuard Assam is engineered as a robust, decoupled disaster management platform delivering real-time flood monitoring, risk simulation, and early warning intelligence across Assam's 33 districts.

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

## 2. Component Breakdown

### 2.1 Frontend Architecture (`src/`)

- **State Management & Decoupling**: Built around React Context (`AuthContext`, `LanguageContext`) and service facades in `src/services/`.
- **Decoupled Dual-Mode Operation**: When `VITE_USE_BACKEND=false`, `src/services/api.js` transparently falls back to bundled fixtures (`src/data/dummyData.js`), allowing standalone UI presentation and rapid frontend prototyping without requiring a running Python backend.
- **GIS Mapping Engine**: `src/components/map/MapContainer.jsx` renders GeoJSON boundary layers (`assamBoundaries.json`), river systems (`assamRivers.json`), and interactive gauge overlays with dynamic color-coding (Safe, Moderate, High, Extreme).
- **Explainable AI (XAI)**: `src/components/xai/` contains risk factor waterfall visualizers and scenario simulation controls for emergency dispatchers to perform "what-if" stress testing.

### 2.2 Backend Architecture (`backend/`)

- **FastAPI Core**: Asynchronous ASGI application with modular routers:
  - `routers/auth.py`: User registration, JWT login, and token verification.
  - `routers/districts.py`: District-level hydrological telemetry, geo coordinates, and facility lookups.
  - `routers/dashboard.py`: Top metrics, statewide statistics, and time-series chart data.
  - `routers/alerts.py`: Emergency broadcast management and severity tier filtering.
  - `routers/predict.py`: Real-time ML inference integration with fallback heuristics and model metadata reflection.
  - `routers/admin.py` & `routers/facilities.py`: System administration, shelter capacity, and hospital management.
- **Data Models**: Relational schemas mapped using SQLAlchemy Declarative Base with asynchronous `aiosqlite` drivers.

---

## 3. Hydrological Data & ML Pipeline (`ml/`)

### 3.1 Data Sources & Synthesis

1. **NASA GPM IMERG**: High-resolution historical precipitation records (2015–2025) aggregated across all Assam districts.
2. **Central Water Commission (CWC)**: Point-in-time station gauge observations across major river basins (Brahmaputra, Barak, Subansiri, Jia Bharali, Kopili).
3. **Open-Meteo Historical Archive & Flood API**: 10-year hydrological backfill providing daily mean temperature, relative humidity, soil moisture (0–7cm layer), and modelled river discharge ($m^3/s$).
4. **ASDMA Records**: Historical flood inundation records and impact metrics.

### 3.2 Preprocessing & Feature Engineering (`ml/preprocessed_v2/`)

- **Temporal Train/Validation/Test Split**:
  - **Train**: 2015-05-08 to 2021-12-31 (~54,900 rows)
  - **Validation**: 2022-01-01 to 2023-12-31 (~14,600 rows)
  - **Test**: 2024-01-01 to 2025-12-31 (~14,600 rows)
- **Feature Set (36 Hydrometeorological Signals)**:
  - **Precipitation**: Daily rainfall, 1-day lag, 2-day lag, 3-day lag, 7-day lag, 3-day rolling mean, 7-day rolling mean, 7-day max, rainfall percentile, rainfall change, heavy rain indicator ($>64.5\text{ mm}$), sustained heavy rain indicator.
  - **Hydrology & Atmospheric**: River discharge ($m^3/s$), 1-day discharge lag, 3-day & 7-day rolling discharge, relative humidity, 1-day/3-day/7-day humidity metrics, mean temperature, soil moisture fraction, and soil moisture rolling dynamics.
  - **Topography & Geomorphology**: Mean elevation ($m$), mean slope ($\text{deg}$), river density, monsoon seasonal phase, and label-encoded district indices.
- **Standardization & Balancing**:
  - `StandardScaler` fit exclusively on training data to eliminate lookahead leakage.
  - `SMOTE` oversampling applied strictly to training data (35% target positive ratio) to address extreme rare-event class imbalance (~1–5% positive baseline).

### 3.3 Model Selection & Operational Calibration

- **Model**: `HistGradientBoostingClassifier(max_iter=300, learning_rate=0.05, max_depth=6, l2_regularization=1.0)`
- **Rare-Event Thresholding**:
  Because flood events occur in only ~5% of historical district-days, raw tree probabilities average ~18.7% during floods and ~0.26% on dry days. Operational decision thresholds are calibrated accordingly:
  - **Safe**: $< 3.0\%$ raw probability
  - **Moderate**: $\ge 3.0\%$ raw probability ($\sim 10\times$ baseline dry-day risk)
  - **High**: $\ge 10.0\%$ raw probability (upper 50% of flood events)
  - **Extreme**: $\ge 25.0\%$ raw probability (top 25% of catastrophic flood events)

---

## 4. Security & Authentication Architecture

- **JWT Token Authentication**: Passwords hashed using bcrypt; claims signed with SHA-256 JWT tokens expiring after configurable session timeouts.
- **Role-Based Access Control (RBAC)**:
  - **`user` (Citizen / Observer)**: Read-only access to live telemetry, prediction tool, evacuation facilities, and alerts.
  - **`admin` (Disaster Authority)**: Privilege to broadcast alerts, configure telemetric thresholds, and modify system settings.
