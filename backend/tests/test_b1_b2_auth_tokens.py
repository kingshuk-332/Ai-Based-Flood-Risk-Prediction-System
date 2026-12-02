"""Tests for B1 (JWT typ claims) and B2 (single-use reset & password_changed_at)."""
from __future__ import annotations

import anyio
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from backend.auth import create_access_token, create_password_reset_token, decode_token
import backend.database as db_module
from backend.main import app
import backend.routers.auth as auth_router


def test_b1_login_issues_access_typ_and_me_accepts_it():
    with TestClient(app) as client:
        login_res = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert login_res.status_code == 200
        access_token = login_res.json()["token"]
        payload = decode_token(access_token)
        assert payload.get("typ") == "access"

        me_res = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        assert me_res.status_code == 200
        assert me_res.json()["username"] == "admin"


def test_b1_reset_token_rejected_on_admin_users_and_protected_auth_route(monkeypatch):
    captured: dict[str, str] = {}

    async def _fake_send_email(to_email: str, username: str, reset_token: str) -> bool:
        captured["token"] = reset_token
        return True

    monkeypatch.setattr(auth_router, "send_password_reset_email", _fake_send_email)

    with TestClient(app) as client:
        forgot_res = client.post(
            "/api/auth/forgot-password",
            json={"email": "admin@floodguard.in"},
        )
        assert forgot_res.status_code == 200
        reset_token = captured["token"]
        payload = decode_token(reset_token)
        assert payload.get("typ") == "password_reset"

        admin_res = client.get(
            "/api/admin/users",
            headers={"Authorization": f"Bearer {reset_token}"},
        )
        assert admin_res.status_code == 401

        me_res = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {reset_token}"},
        )
        assert me_res.status_code == 401


def test_b1_access_token_rejected_on_reset_password():
    with TestClient(app) as client:
        access_token = create_access_token({"sub": "admin", "role": "admin", "typ": "access"})
        res = client.post(
            "/api/auth/reset-password",
            json={"token": access_token, "new_password": "NewPassword123!"},
        )
        assert res.status_code in (400, 401)

        # Even if purpose is spoofed alongside typ="access", reset_password must reject it
        spoofed = create_access_token(
            {"sub": "admin", "role": "admin", "typ": "access", "purpose": "password_reset"}
        )
        res_spoofed = client.post(
            "/api/auth/reset-password",
            json={"token": spoofed, "new_password": "NewPassword123!"},
        )
        assert res_spoofed.status_code in (400, 401)


def test_b1_legacy_tokens_without_typ_claim(make_token):
    with TestClient(app) as client:
        legacy_access = make_token("admin", "admin", typ=None)
        res_ok = client.get(
            "/api/admin/users",
            headers={"Authorization": f"Bearer {legacy_access}"},
        )
        assert res_ok.status_code == 200

        me_ok = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {legacy_access}"},
        )
        assert me_ok.status_code == 200

        legacy_with_purpose = make_token("admin", "admin", typ=None, purpose="password_reset")
        res_reject = client.get(
            "/api/admin/users",
            headers={"Authorization": f"Bearer {legacy_with_purpose}"},
        )
        assert res_reject.status_code == 401

        me_reject = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {legacy_with_purpose}"},
        )
        assert me_reject.status_code == 401


def test_b2_single_use_reset_token_and_pre_reset_access_invalidation():
    with TestClient(app) as client:
        # 1. Login before reset -> valid access token with iat claim
        login_before = client.post(
            "/api/auth/login",
            json={"username": "user", "password": "user123"},
        )
        assert login_before.status_code == 200
        pre_reset_access_token = login_before.json()["token"]
        assert "iat" in decode_token(pre_reset_access_token)

        me_before = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {pre_reset_access_token}"},
        )
        assert me_before.status_code == 200

        # 2. Issue reset token -> reset once succeeds (200)
        reset_token = create_password_reset_token("user")
        assert "iat" in decode_token(reset_token)

        first_reset = client.post(
            "/api/auth/reset-password",
            json={"token": reset_token, "new_password": "BrandNewUserPass99!"},
        )
        assert first_reset.status_code == 200

        # 3. Reusing the exact same reset token must fail (400/401)
        second_reset = client.post(
            "/api/auth/reset-password",
            json={"token": reset_token, "new_password": "AnotherAttemptPass99!"},
        )
        assert second_reset.status_code in (400, 401)

        # 4. Access token issued BEFORE the password reset must now return 401
        me_after_with_old_token = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {pre_reset_access_token}"},
        )
        assert me_after_with_old_token.status_code == 401

        # 5. New login after reset succeeds (200) and works on protected route
        login_after = client.post(
            "/api/auth/login",
            json={"username": "user", "password": "BrandNewUserPass99!"},
        )
        assert login_after.status_code == 200
        new_access_token = login_after.json()["token"]

        me_after_new_token = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {new_access_token}"},
        )
        assert me_after_new_token.status_code == 200
        assert me_after_new_token.json()["username"] == "user"


def test_b2_startup_migration_adds_password_changed_at_idempotently(tmp_path):
    legacy_db = tmp_path / "pytest_legacy_users.db"
    legacy_url = f"sqlite+aiosqlite:///{legacy_db.as_posix()}"

    async def _run_check() -> list[str]:
        eng = create_async_engine(
            legacy_url,
            connect_args={"check_same_thread": False},
            poolclass=NullPool,
        )
        try:
            async with eng.begin() as conn:
                await conn.execute(
                    text(
                        "CREATE TABLE users ("
                        "id INTEGER PRIMARY KEY AUTOINCREMENT, "
                        "username VARCHAR(50) NOT NULL, "
                        "email VARCHAR(120) NOT NULL, "
                        "hashed_password VARCHAR(255) NOT NULL, "
                        "role VARCHAR(20) NOT NULL"
                        ")"
                    )
                )
            # Run startup migration twice to verify idempotency
            await db_module.run_startup_migrations(eng)
            await db_module.run_startup_migrations(eng)

            async with eng.connect() as conn:
                res = await conn.execute(text("PRAGMA table_info(users)"))
                return [row[1] for row in res.fetchall()]
        finally:
            await eng.dispose()

    cols = anyio.run(_run_check)
    assert "password_changed_at" in cols
