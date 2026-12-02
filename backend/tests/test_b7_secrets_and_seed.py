"""Tests for B7: SECRET_KEY hardening, seed password rules, and explicit frontend demo mode."""
from __future__ import annotations

import logging
import re
from pathlib import Path

import anyio
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.auth import verify_password
from backend.config import PROJECT_ROOT, Settings, _DEFAULT_SECRET_KEY
from backend.database import Base
from backend.models.user import User
import backend.seed as seed_mod


def test_config_exposes_required_security_fields():
    s = Settings(_env_file=None)
    assert s.ENVIRONMENT == "development"
    assert s.TRUSTED_PROXIES == ""
    assert s.ALLOW_MOCK_FALLBACK is False
    assert s.SEED_ADMIN_PASSWORD == ""
    assert s.SEED_USER_PASSWORD == ""


def test_config_rejects_default_or_short_secret_outside_development():
    # Default SECRET_KEY in production -> ValueError
    with pytest.raises(ValueError, match="SECRET_KEY"):
        Settings(_env_file=None, ENVIRONMENT="production", SECRET_KEY=_DEFAULT_SECRET_KEY)

    # Short SECRET_KEY (<32 chars) in staging -> ValueError
    with pytest.raises(ValueError, match="32"):
        Settings(_env_file=None, ENVIRONMENT="staging", SECRET_KEY="too-short-secret-key")

    # Strong 32+ char non-default SECRET_KEY in production -> OK
    strong_secret = "S" * 40
    cfg = Settings(_env_file=None, ENVIRONMENT="production", SECRET_KEY=strong_secret)
    assert cfg.SECRET_KEY == strong_secret


def test_config_warns_in_development_when_secret_default_or_short(caplog):
    with caplog.at_level(logging.WARNING, logger="config"):
        Settings(_env_file=None, ENVIRONMENT="development", SECRET_KEY=_DEFAULT_SECRET_KEY)
    assert any("SECRET_KEY" in rec.message for rec in caplog.records)

    caplog.clear()
    with caplog.at_level(logging.WARNING, logger="config"):
        Settings(_env_file=None, ENVIRONMENT="development", SECRET_KEY="short-dev-key")
    assert any("SECRET_KEY" in rec.message for rec in caplog.records)


def _run_seed_against_temp_db(tmp_db_path: Path, cfg: Settings, monkeypatch: pytest.MonkeyPatch):
    from backend.scrapers import cwc_scraper

    async def _fast_snapshot(_db):
        return {"stations": 0, "readings": 0, "skipped": []}

    async def _runner():
        temp_engine = create_async_engine(
            f"sqlite+aiosqlite:///{tmp_db_path}",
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
            await seed_mod.seed()
            async with temp_session_factory() as session:
                users = (await session.execute(select(User).order_by(User.username))).scalars().all()
                return {u.username: u for u in users}
        finally:
            await temp_engine.dispose()

    return anyio.run(_runner)


def test_seed_non_production_generates_random_passwords_once(tmp_path, monkeypatch, capsys):
    raw_dir = tmp_path / "empty_raw"
    raw_dir.mkdir()
    cfg = Settings(
        _env_file=None,
        ENVIRONMENT="development",
        SEED_ADMIN_PASSWORD="",
        SEED_USER_PASSWORD="",
        DATABASE_RAW_DIR=str(raw_dir),
    )
    users = _run_seed_against_temp_db(tmp_path / "dev_seed.db", cfg, monkeypatch)
    out = capsys.readouterr().out

    assert "admin" in users
    assert "user" in users
    assert not verify_password("admin123", users["admin"].hashed_password)
    assert not verify_password("user123", users["user"].hashed_password)

    admin_match = re.search(r"Generated one-time password for 'admin':\s*(\S+)", out)
    user_match = re.search(r"Generated one-time password for 'user':\s*(\S+)", out)
    assert admin_match is not None, f"Expected generated admin password in output, got:\n{out}"
    assert user_match is not None, f"Expected generated user password in output, got:\n{out}"
    assert len(admin_match.group(1)) >= 16
    assert len(user_match.group(1)) >= 16
    assert verify_password(admin_match.group(1), users["admin"].hashed_password)
    assert verify_password(user_match.group(1), users["user"].hashed_password)


def test_seed_production_requires_admin_password_and_omits_demo_user(tmp_path, monkeypatch, capsys):
    raw_dir = tmp_path / "empty_raw"
    raw_dir.mkdir()

    # Missing SEED_ADMIN_PASSWORD in production -> exits non-zero (1)
    missing_cfg = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="P" * 40,
        SEED_ADMIN_PASSWORD="",
        DATABASE_RAW_DIR=str(raw_dir),
    )
    with pytest.raises(SystemExit) as exc_info:
        _run_seed_against_temp_db(tmp_path / "prod_fail.db", missing_cfg, monkeypatch)
    assert exc_info.value.code == 1

    # Valid SEED_ADMIN_PASSWORD in production -> seeds admin only, never user, never prints secret
    prod_pw = "ProdAdminStrongPass!987654"
    valid_cfg = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="P" * 40,
        SEED_ADMIN_PASSWORD=prod_pw,
        DATABASE_RAW_DIR=str(raw_dir),
    )
    capsys.readouterr()
    users = _run_seed_against_temp_db(tmp_path / "prod_ok.db", valid_cfg, monkeypatch)
    out = capsys.readouterr().out

    assert "admin" in users
    assert "user" not in users
    assert verify_password(prod_pw, users["admin"].hashed_password)
    assert prod_pw not in out


def test_frontend_explicit_demo_mode_and_clean_bundle():
    runtime_cfg = PROJECT_ROOT / "src" / "lib" / "runtimeConfig.js"
    assert runtime_cfg.exists(), "Expected src/lib/runtimeConfig.js for explicit VITE_USE_BACKEND handling"
    rc_text = runtime_cfg.read_text(encoding="utf-8")
    assert "VITE_USE_BACKEND" in rc_text
    assert "console.warn" in rc_text

    layout_text = (PROJECT_ROOT / "src" / "components" / "layout" / "AppLayout.jsx").read_text(encoding="utf-8")
    navbar_text = (PROJECT_ROOT / "src" / "components" / "layout" / "Navbar.jsx").read_text(encoding="utf-8")
    assert "DEMO MODE" in layout_text or "DEMO MODE" in navbar_text

    auth_ctx = (PROJECT_ROOT / "src" / "context" / "AuthContext.jsx").read_text(encoding="utf-8")
    assert "import.meta.env.DEV" in auth_ctx

    dist_dir = PROJECT_ROOT / "dist"
    if dist_dir.exists():
        for asset in dist_dir.rglob("*"):
            if asset.is_file() and asset.suffix in {".js", ".html", ".mjs"}:
                text = asset.read_text(encoding="utf-8", errors="ignore")
                assert "admin123" not in text, f"Hardcoded admin123 leaked into {asset.name}"
                assert "user123" not in text, f"Hardcoded user123 leaked into {asset.name}"
