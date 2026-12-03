"""FloodPred Assam — FastAPI application entry point.

Registers all API routers under /api and configures CORS for the React frontend.
Run with:
    uvicorn backend.main:app --reload --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError

logging.basicConfig(level=logging.INFO, format="%(levelname)s:%(name)s:%(message)s")

from backend.config import get_settings
import backend.database as db_module
from backend.database import Base, engine, init_db
from backend.rate_limit import ensure_configured_rate_limiter, get_rate_limiter_status
from backend.security_headers import SecurityHeadersMiddleware
from backend.routers import (
    admin,
    alerts,
    auth,
    dashboard,
    districts,
    facilities,
    historical,
    news,
    predict,
    weather,
)

settings = get_settings()
_ = Base
_ = engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables and apply idempotent migrations on startup."""
    cfg = get_settings()
    validate_cors_origins(parse_cors_origins(cfg.CORS_ORIGINS), cfg.AUTH_COOKIE_MODE)
    ensure_configured_rate_limiter(cfg)
    await init_db(db_module.engine)
    yield


app = FastAPI(
    title="FloodPred Assam API",
    version="1.0.0",
    description="Backend API for the AI-Based Flood Risk Prediction & Early Warning System for Assam",
    lifespan=lifespan,
)

def parse_cors_origins(cors_origins: str) -> list[str]:
    """Parse comma-separated CORS origins, stripping whitespace and empty entries."""
    return [o.strip() for o in cors_origins.split(",") if o.strip()]


def validate_cors_origins(origins: list[str], auth_cookie_mode: bool) -> list[str]:
    """Refuse wildcard or empty CORS_ORIGINS when AUTH_COOKIE_MODE is enabled."""
    if auth_cookie_mode and (not origins or "*" in origins):
        raise ValueError(
            "CORS_ORIGINS must specify explicit origins and must not contain '*' "
            "when AUTH_COOKIE_MODE is enabled."
        )
    return origins


# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=validate_cors_origins(
        parse_cors_origins(settings.CORS_ORIGINS),
        settings.AUTH_COOKIE_MODE,
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)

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
    except (SQLAlchemyError, OSError, RuntimeError) as exc:
        db_ok = False
        db_error = str(exc)

    rl_status = get_rate_limiter_status()
    rl_degraded = bool(rl_status["degraded"])

    return {
        "status": "ok" if (db_ok and not rl_degraded) else "degraded",
        "modelAvailable": model_path.exists(),
        "modelFile": model_path.name,  # filename only — no server filesystem paths exposed
        "databaseAvailable": db_ok,
        "databaseError": db_error,  # None when healthy
        "rateLimiterBackend": rl_status["backend"],
        "rateLimiterDegraded": rl_degraded,
    }
