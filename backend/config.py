"""Application configuration loaded from environment variables."""
from __future__ import annotations

import logging
from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("config")

# Resolve project root (one level above backend/)
PROJECT_ROOT = Path(__file__).resolve().parents[1]

_DEFAULT_SECRET_KEY = "change-me-in-production-use-a-long-random-string"
_DEFAULT_FROM_EMAIL = "no-reply@floodpred.assam.gov.in"


class Settings(BaseSettings):
    """All configurable knobs, with sensible defaults for local dev."""

    # Runtime environment & security controls
    ENVIRONMENT: str = "development"
    TRUSTED_PROXIES: str = ""
    ALLOW_MOCK_FALLBACK: bool = False
    SEED_ADMIN_PASSWORD: str = ""
    SEED_USER_PASSWORD: str = ""

    # Database
    DATABASE_URL: str = f"sqlite+aiosqlite:///{PROJECT_ROOT / 'backend' / 'floodguard.db'}"

    # JWT & opt-in HttpOnly cookie auth
    SECRET_KEY: str = _DEFAULT_SECRET_KEY
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    AUTH_COOKIE_MODE: bool = False

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Rate limiting (memory for single-worker dev; redis for multi-worker production)
    RATE_LIMIT_BACKEND: str = "memory"
    REDIS_URL: str = "redis://localhost:6379/0"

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
    SMTP_FROM: str = _DEFAULT_FROM_EMAIL
    EMAILS_FROM_EMAIL: str = _DEFAULT_FROM_EMAIL
    EMAILS_FROM_NAME: str = "FloodPred Assam"
    FRONTEND_URL: str = "http://localhost:5173"

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def _validate_security_settings(self) -> "Settings":
        if self.SMTP_FROM != _DEFAULT_FROM_EMAIL and self.EMAILS_FROM_EMAIL == _DEFAULT_FROM_EMAIL:
            self.EMAILS_FROM_EMAIL = self.SMTP_FROM

        env_norm = (self.ENVIRONMENT or "development").strip().lower()
        is_default = self.SECRET_KEY == _DEFAULT_SECRET_KEY
        is_short = len(self.SECRET_KEY) < 32

        if is_default or is_short:
            if env_norm != "development":
                raise ValueError(
                    "SECRET_KEY must not be the default value and must be at least "
                    "32 characters when ENVIRONMENT is not 'development'."
                )
            logger.warning(
                "Insecure SECRET_KEY configured in development mode (default=%s, length=%d; "
                "minimum 32 characters required outside development).",
                is_default,
                len(self.SECRET_KEY),
            )
        if self.AUTH_COOKIE_MODE:
            parsed_origins = [o.strip() for o in (self.CORS_ORIGINS or "").split(",") if o.strip()]
            if not parsed_origins or "*" in parsed_origins:
                raise ValueError(
                    "CORS_ORIGINS must specify explicit origins and must not contain '*' "
                    "when AUTH_COOKIE_MODE is enabled."
                )

        backend_norm = (self.RATE_LIMIT_BACKEND or "memory").strip().lower()
        if backend_norm not in {"memory", "redis"}:
            raise ValueError("RATE_LIMIT_BACKEND must be 'memory' or 'redis'.")
        self.RATE_LIMIT_BACKEND = backend_norm

        return self


@lru_cache()
def get_settings() -> Settings:
    return Settings()
