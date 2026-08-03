"""Application configuration loaded from environment variables."""
from __future__ import annotations


from pathlib import Path
from functools import lru_cache

from pydantic_settings import BaseSettings

# Resolve project root (one level above backend/)
PROJECT_ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """All configurable knobs, with sensible defaults for local dev."""

    # Database
    DATABASE_URL: str = f"sqlite+aiosqlite:///{PROJECT_ROOT / 'backend' / 'floodguard.db'}"

    # JWT
    SECRET_KEY: str = "change-me-in-production-use-a-long-random-string"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # ML model
    FLOOD_MODEL_PATH: str = str(PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline.joblib")

    # Paths
    DATABASE_RAW_DIR: str = str(PROJECT_ROOT / "database_raw")

    class Config:
        env_file = str(PROJECT_ROOT / ".env")
        env_file_encoding = "utf-8"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
