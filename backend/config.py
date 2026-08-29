"""Application configuration loaded from environment variables."""
from __future__ import annotations


import logging
from pathlib import Path
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("config")


# Resolve project root (one level above backend/)
PROJECT_ROOT = Path(__file__).resolve().parents[1]

_DEFAULT_SECRET_KEY = "change-me-in-production-use-a-long-random-string"


class Settings(BaseSettings):
    """All configurable knobs, with sensible defaults for local dev."""

    # Database
    DATABASE_URL: str = f"sqlite+aiosqlite:///{PROJECT_ROOT / 'backend' / 'floodguard.db'}"

    # JWT
    SECRET_KEY: str = _DEFAULT_SECRET_KEY
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # ML model
    FLOOD_MODEL_PATH: str = str(PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline.joblib")

    # Paths
    DATABASE_RAW_DIR: str = str(PROJECT_ROOT / "database_raw")

    # Email / SMTP Transactional Delivery
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USER: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_TLS: bool = True
    EMAILS_FROM_EMAIL: str = "no-reply@floodguard-assam.gov.in"
    EMAILS_FROM_NAME: str = "FloodGuard Assam"
    FRONTEND_URL: str = "http://localhost:5173"

    # Set ENVIRONMENT=production on the real deployment (Render) so the
    # default-SECRET_KEY guard below actually fires there, while local dev
    # (which never sets this) is unaffected.
    ENVIRONMENT: str = "development"

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache()
def get_settings() -> Settings:
    settings = Settings()
    if settings.ENVIRONMENT == "production" and settings.SECRET_KEY == _DEFAULT_SECRET_KEY:
        # Refuse to boot rather than silently issuing JWTs anyone can forge
        # with the well-known default key. Set a real SECRET_KEY env var
        # before deploying (render.yaml does this via generateValue).
        raise RuntimeError(
            "SECRET_KEY is still the default value. Set a real SECRET_KEY "
            "environment variable before running with ENVIRONMENT=production."
        )
    if settings.SECRET_KEY == _DEFAULT_SECRET_KEY:
        logger.warning(
            "Using the default SECRET_KEY — fine for local dev, but never deploy with this."
        )
    return settings
