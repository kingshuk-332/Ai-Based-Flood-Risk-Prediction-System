# 🌊 FloodGuard Assam — Backend Service

FastAPI async backend service powering the FloodGuard Assam disaster monitoring and flood risk forecasting system.

---

## 🚀 Key Features

- **Asynchronous Database Persistence**: Powered by SQLAlchemy async engine and SQLite (`sqlite+aiosqlite:///backend/floodguard.db`).
- **RESTful Endpoints**: Modular routers for authentication, district data, dashboard metrics, live weather, emergency alerts, hospitals, shelters, and prediction services.
- **JWT Authentication & RBAC**: Role-based access control supporting `admin` (emergency coordinators) and `user` (citizens/responders).
- **ML Integration**: Seamless integration with the trained scikit-learn machine learning engine (`ml/artifacts/experimental_baseline.joblib`) with physical stress factor blending and rare-event calibration.
- **CWC River Station Ingestion**: Pre-seeded with 55+ Central Water Commission (CWC) monitoring stations across Assam.

---

## 🛠️ Quick Start

### 1. Environment Setup

```bash
# From repository root:
python -m venv .venv

# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# Linux / macOS
source .venv/bin/activate

# Install dependencies
pip install -r backend/requirements.txt
```

### 2. Database Seeding

Populate the database with all 33 Assam districts, CWC stations, sensor readings, demo users, shelters, hospitals, and historical flood records:

```bash
python -m backend.seed
```

Default seeded credentials:
- **Admin**: `admin` / `admin123`
- **User**: `user` / `user123`

### 3. Start API Server

```bash
uvicorn backend.main:app --reload --port 8000
```

- API Base: `http://127.0.0.1:8000/api`
- OpenAPI Docs: `http://127.0.0.1:8000/docs`
- Redoc: `http://127.0.0.1:8000/redoc`

---

## 📂 Directory Layout

```
backend/
├── auth.py              # Password hashing & JWT token issuance/verification
├── config.py            # Pydantic Settings & environment variable loader
├── database.py          # SQLAlchemy async sessionmaker & engine setup
├── floodguard.db        # SQLite persistent database (created by seed.py)
├── main.py              # FastAPI application factory & CORS configuration
├── risk.py              # Heuristic flood probability & advisory calculations
├── seed.py              # Full database initializer and station/district seeder
├── models/              # SQLAlchemy database ORM models
│   ├── alert.py
│   ├── district.py
│   ├── flood_event.py
│   ├── hospital.py
│   ├── reading.py
│   ├── shelter.py
│   ├── station.py
│   ├── system_config.py
│   └── user.py
├── routers/             # FastAPI REST endpoint modules
│   ├── admin.py
│   ├── alerts.py
│   ├── auth.py
│   ├── dashboard.py
│   ├── districts.py
│   ├── facilities.py
│   ├── historical.py
│   ├── news.py
│   ├── predict.py
│   └── weather.py
├── schemas/             # Pydantic request/response validation models
├── scrapers/            # CWC gauge snapshot & ASDMA data parser
├── services/            # Background proxies (live weather & river telemetry)
└── tests/               # Pytest suite for backend endpoints & auth
```

---

## 🧪 Testing

Execute backend test suite:

```bash
.venv\Scripts\pytest backend/tests
```
