"""Tests for B16 (missing raw seed warnings & docs) and B18 (specific exception handling)."""
from __future__ import annotations

import logging
from pathlib import Path

import anyio
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.config import PROJECT_ROOT, Settings
import backend.seed as seed_mod


def test_env_example_documents_all_runtime_variables():
    env_text = (PROJECT_ROOT / ".env.example").read_text(encoding="utf-8")
    required_vars = [
        "ENVIRONMENT",
        "SECRET_KEY",
        "DATABASE_URL",
        "CORS_ORIGINS",
        "TRUSTED_PROXIES",
        "ALLOW_MOCK_FALLBACK",
        "SEED_ADMIN_PASSWORD",
        "SEED_USER_PASSWORD",
        "SMTP_HOST",
        "SMTP_PORT",
        "SMTP_USER",
        "SMTP_PASSWORD",
        "SMTP_FROM",
        "FRONTEND_URL",
        "VITE_API_URL",
        "VITE_USE_BACKEND",
    ]
    for var in required_vars:
        assert f"{var}=" in env_text, f"Missing {var} in .env.example"


def test_seed_warns_with_exact_missing_raw_file_paths(tmp_path, monkeypatch, capsys, caplog):
    from backend.scrapers import cwc_scraper

    missing_raw_dir = tmp_path / "missing_database_raw"
    expected_weather_json = missing_raw_dir / "weather.json"

    async def _fast_snapshot(_db):
        return {"stations": 0, "readings": 0, "skipped": []}

    cfg = Settings(
        _env_file=None,
        ENVIRONMENT="development",
        SEED_ADMIN_PASSWORD="DevAdminStrongPassword123!",
        SEED_USER_PASSWORD="DevUserStrongPassword123!",
        DATABASE_RAW_DIR=str(missing_raw_dir),
    )

    async def _runner():
        temp_engine = create_async_engine(
            f"sqlite+aiosqlite:///{tmp_path / 'b16_seed.db'}",
            connect_args={"check_same_thread": False},
        )
        temp_session_factory = async_sessionmaker(
            temp_engine, class_=AsyncSession, expire_on_commit=False
        )
        monkeypatch.setattr(seed_mod, "engine", temp_engine)
        monkeypatch.setattr(seed_mod, "AsyncSessionLocal", temp_session_factory)
        monkeypatch.setattr(seed_mod, "get_settings", lambda: cfg)
        monkeypatch.setattr(cwc_scraper, "ingest_snapshot", _fast_snapshot)
        try:
            with caplog.at_level(logging.WARNING):
                await seed_mod.seed()
        finally:
            await temp_engine.dispose()

    anyio.run(_runner)
    stdout = capsys.readouterr().out
    logged = "\n".join(rec.getMessage() for rec in caplog.records)
    combined = f"{stdout}\n{logged}"

    assert "WARNING" in combined or "WARN" in combined
    assert str(missing_raw_dir) in combined, (
        f"Expected exact missing directory path {missing_raw_dir} in warning output, got:\n{combined}"
    )
    assert str(expected_weather_json) in combined, (
        f"Expected exact missing file path {expected_weather_json} in warning output, got:\n{combined}"
    )


def test_setup_docs_cover_database_raw_and_seed_fallbacks():
    setup_md = (PROJECT_ROOT / "docs" / "SETUP.md").read_text(encoding="utf-8")
    assert "database_raw" in setup_md
    assert "weather.json" in setup_md
    assert "SEED_ADMIN_PASSWORD" in setup_md
