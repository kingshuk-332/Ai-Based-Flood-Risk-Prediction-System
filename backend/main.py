"""FloodGuard Assam — FastAPI application entry point.

Registers all API routers under /api and configures CORS for the React frontend.
Run with:
    uvicorn backend.main:app --reload --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

logging.basicConfig(level=logging.INFO, format="%(levelname)s:%(name)s:%(message)s")

from backend.config import get_settings
from backend.database import Base, engine
from backend.routers import auth, districts, dashboard, weather, alerts, facilities, historical, news, predict, admin

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables on startup (safe no-op if they already exist)."""
    # Import models so Base.metadata knows about them
    import backend.models  # noqa: F401
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield


app = FastAPI(
    title="FloodGuard Assam API",
    version="1.0.0",
    description="Backend API for the AI-Based Flood Risk Prediction & Early Warning System for Assam",
    lifespan=lifespan,
)

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# API Routers — all under /api
# ---------------------------------------------------------------------------
api_prefix = "/api"

app.include_router(auth.router, prefix=api_prefix)
app.include_router(districts.router, prefix=api_prefix)
app.include_router(dashboard.router, prefix=api_prefix)
app.include_router(weather.router, prefix=api_prefix)
app.include_router(alerts.router, prefix=api_prefix)
app.include_router(facilities.router, prefix=api_prefix)
app.include_router(historical.router, prefix=api_prefix)
app.include_router(news.router, prefix=api_prefix)
app.include_router(predict.router, prefix=api_prefix)
app.include_router(admin.router, prefix=api_prefix)


# ---------------------------------------------------------------------------
# Health check (root level)
# ---------------------------------------------------------------------------
@app.get("/api/health")
async def health():
    from pathlib import Path

    from sqlalchemy import text

    from backend.database import AsyncSessionLocal

    model_path = Path(settings.FLOOD_MODEL_PATH)

    db_ok = True
    db_error = None
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
    except Exception as exc:  # noqa: BLE001 — health check must never 500, just report
        db_ok = False
        db_error = str(exc)

    return {
        "status": "ok" if db_ok else "degraded",
        "modelAvailable": model_path.exists(),
        "modelFile": model_path.name,  # filename only — no server filesystem paths exposed
        "databaseAvailable": db_ok,
        "databaseError": db_error,  # None when healthy
    }
