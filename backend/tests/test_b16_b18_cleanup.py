"""Tests for B16 (missing raw seed warnings & docs) and B18 (specific exception handling)."""
from __future__ import annotations

import logging
import re
from pathlib import Path

import anyio
import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError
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


# ──────────────────────────────────────────────────────────────────────────────
# B18: Specific exception handling and structured logging across routers/scrapers
# ──────────────────────────────────────────────────────────────────────────────

B18_TARGET_FILES = [
    PROJECT_ROOT / "backend" / "routers" / "admin.py",
    PROJECT_ROOT / "backend" / "routers" / "alerts.py",
    PROJECT_ROOT / "backend" / "routers" / "dashboard.py",
    PROJECT_ROOT / "backend" / "routers" / "districts.py",
    PROJECT_ROOT / "backend" / "routers" / "facilities.py",
    PROJECT_ROOT / "backend" / "routers" / "historical.py",
    PROJECT_ROOT / "backend" / "routers" / "news.py",
    PROJECT_ROOT / "backend" / "routers" / "weather.py",
    PROJECT_ROOT / "backend" / "scrapers" / "asdma_scraper.py",
]


def test_b18_no_broad_except_or_noqa_in_owned_modules():
    broad_pattern = re.compile(r"^\s*except\s+(Exception|BaseException)\b|^\s*except\s*:", re.MULTILINE)
    for file_path in B18_TARGET_FILES:
        source = file_path.read_text(encoding="utf-8")
        assert not broad_pattern.search(source), f"Broad except found in {file_path.name}"
        assert "# noqa" not in source, f"# noqa suppression found in {file_path.name}"


def test_b18_admin_ingestion_logs_and_records_sqlalchemy_error(monkeypatch, caplog):
    from backend.routers import admin as admin_router

    class _FailingSessionCtx:
        async def __aenter__(self):
            raise SQLAlchemyError("simulated sqlite disk I/O failure")

        async def __aexit__(self, exc_type, exc, tb):
            return False

    saved_state = dict(admin_router._INGEST_STATE)
    monkeypatch.setattr(admin_router, "AsyncSessionLocal", lambda: _FailingSessionCtx())
    try:
        with caplog.at_level(logging.ERROR):
            anyio.run(admin_router._run_ingestion_job)
        assert admin_router._INGEST_STATE["status"] == "failed"
        assert "simulated sqlite disk I/O failure" in (admin_router._INGEST_STATE["error"] or "")
        assert any(
            "simulated sqlite disk I/O failure" in rec.getMessage() or rec.exc_info is not None
            for rec in caplog.records
        ), "Expected logger.exception / ERROR log when ingestion job fails"
    finally:
        admin_router._INGEST_STATE.clear()
        admin_router._INGEST_STATE.update(saved_state)


def test_b18_weather_live_handles_malformed_json_with_502(monkeypatch, caplog):
    from backend.routers import weather as weather_router

    def _mock_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"<html>upstream gateway html</html>")

    real_async_client = httpx.AsyncClient

    def _patched_client(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(_mock_handler)
        return real_async_client(*args, **kwargs)

    monkeypatch.setattr(weather_router.httpx, "AsyncClient", _patched_client)

    async def _call():
        return await weather_router.live_weather(lat=26.1445, lng=91.7362)

    with caplog.at_level(logging.ERROR, logger="weather"):
        with pytest.raises(HTTPException) as exc_info:
            anyio.run(_call)
    assert exc_info.value.status_code == 502
    assert any(rec.levelno >= logging.ERROR for rec in caplog.records)


def test_b18_districts_live_signals_degrades_gracefully_on_http_error(monkeypatch, caplog):
    from backend.routers import districts as districts_router

    async def _fail_weather(_districts):
        raise httpx.ConnectTimeout("open-meteo weather timed out")

    async def _ok_river(_districts):
        return {"majuli": {"discharge": 4200.0}}

    monkeypatch.setattr(districts_router, "fetch_all_districts_weather", _fail_weather)
    monkeypatch.setattr(districts_router, "fetch_all_districts_river", _ok_river)

    async def _call():
        return await districts_router._fetch_live_signals(
            [{"id": "majuli", "name": "Majuli", "lat": 26.95, "lng": 94.16}]
        )

    with caplog.at_level(logging.WARNING):
        live_w, live_r = anyio.run(_call)

    assert live_w == {}
    assert live_r == {"majuli": {"discharge": 4200.0}}
    assert any("open-meteo weather timed out" in rec.getMessage() for rec in caplog.records)
