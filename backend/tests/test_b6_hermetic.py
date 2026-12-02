"""Tests for B6: hermetic temporary SQLite DB fixtures and floodguard.db guard."""
from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

import backend
import backend.database as db_module
from backend.database import get_db
from backend.main import app


FLOODGUARD_DB_PATH = Path(backend.__file__).resolve().parent / "floodguard.db"


def test_active_engine_uses_pytest_temp_db_and_never_touches_floodguard_db():
    engine_url = str(db_module.engine.url)
    assert "pytest" in engine_url.lower(), f"Expected temp pytest DB URL, got {engine_url}"
    assert "floodguard.db" not in engine_url or "pytest" in engine_url.lower()
    assert get_db in app.dependency_overrides, "Expected get_db to be overridden on FastAPI app"
    assert not FLOODGUARD_DB_PATH.exists(), "backend/floodguard.db must never be created during tests"


def test_lifespan_and_seeded_entities_are_hermetic():
    with TestClient(app) as client:
        health_res = client.get("/api/health")
        assert health_res.status_code == 200
        assert health_res.json()["databaseAvailable"] is True

        login_res = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert login_res.status_code == 200
        token = login_res.json()["token"]

        users_res = client.get(
            "/api/admin/users",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert users_res.status_code == 200
        usernames = {u["username"] for u in users_res.json()}
        assert {"admin", "user"}.issubset(usernames)

    assert not FLOODGUARD_DB_PATH.exists(), "backend/floodguard.db must not be created by lifespan or queries"


def test_make_token_and_random_user_fixtures(make_token, create_random_user):
    admin_token = make_token("admin", "admin", typ="access")
    with TestClient(app) as client:
        res = client.get(
            "/api/admin/users",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert res.status_code == 200

        rand_info = create_random_user()
        login_res = client.post(
            "/api/auth/login",
            json={"username": rand_info["username"], "password": rand_info["password"]},
        )
        assert login_res.status_code == 200
        assert login_res.json()["user"]["username"] == rand_info["username"]
