"""Tests for B1 (JWT typ claims) and B2 (single-use reset & password_changed_at)."""
from __future__ import annotations

from fastapi.testclient import TestClient

from backend.auth import create_access_token, decode_token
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
