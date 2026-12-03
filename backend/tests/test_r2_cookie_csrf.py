"""Tests for R2: opt-in HttpOnly cookie auth, double-submit CSRF, Bearer precedence, logout, and CORS validation."""
from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
import pytest

from backend.auth import create_access_token, create_password_reset_token
from backend.config import Settings, get_settings
from backend.main import app


def _set_cookie_headers_by_name(response) -> dict[str, str]:
    """Return raw Set-Cookie header strings keyed by cookie name."""
    raw_headers = response.headers.get_list("set-cookie")
    by_name: dict[str, str] = {}
    for raw in raw_headers:
        first_pair = raw.split(";", 1)[0].strip()
        if "=" in first_pair:
            name = first_pair.split("=", 1)[0].strip()
            by_name[name] = raw
    return by_name


def test_r2_cookie_login_and_register_flags_in_dev_and_non_dev(monkeypatch):
    cfg = get_settings()

    # 1. Default mode (AUTH_COOKIE_MODE=False): no auth cookies emitted
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", False, raising=False)
    monkeypatch.setattr(cfg, "ENVIRONMENT", "development")
    with TestClient(app) as client:
        default_res = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert default_res.status_code == 200
        assert "token" in default_res.json()
        assert "floodpred_session" not in _set_cookie_headers_by_name(default_res)
        assert "floodpred_csrf" not in _set_cookie_headers_by_name(default_res)

    # 2. Cookie mode in development: HttpOnly + SameSite=lax, NO Secure attribute
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", True, raising=False)
    monkeypatch.setattr(cfg, "ENVIRONMENT", "development")
    with TestClient(app) as client:
        dev_login = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert dev_login.status_code == 200
        body = dev_login.json()
        assert body["user"]["username"] == "admin"
        assert isinstance(body["token"], str) and len(body["token"]) > 20

        dev_cookies = _set_cookie_headers_by_name(dev_login)
        assert "floodpred_session" in dev_cookies
        assert "floodpred_csrf" in dev_cookies

        sess_raw = dev_cookies["floodpred_session"].lower()
        assert "httponly" in sess_raw
        assert "samesite=lax" in sess_raw
        assert "path=/" in sess_raw
        assert "; secure" not in sess_raw

        csrf_raw = dev_cookies["floodpred_csrf"].lower()
        assert "httponly" not in csrf_raw
        assert "samesite=lax" in csrf_raw
        assert "path=/" in csrf_raw
        assert "; secure" not in csrf_raw
        assert len(dev_login.cookies.get("floodpred_csrf") or "") >= 32

        # Register also sets both cookies and preserves JSON body
        dev_reg = client.post(
            "/api/auth/register",
            json={
                "username": "cookie_reg_user",
                "email": "cookie_reg@example.com",
                "password": "StrongPassword123!",
            },
        )
        assert dev_reg.status_code == 201
        assert dev_reg.json()["user"]["username"] == "cookie_reg_user"
        assert "token" in dev_reg.json()
        reg_cookies = _set_cookie_headers_by_name(dev_reg)
        assert "floodpred_session" in reg_cookies
        assert "floodpred_csrf" in reg_cookies

    # 3. Cookie mode outside development (production): Secure flag MUST be set
    monkeypatch.setattr(cfg, "ENVIRONMENT", "production")
    monkeypatch.setattr(cfg, "SECRET_KEY", "P" * 40)
    with TestClient(app, base_url="https://testserver") as client:
        prod_login = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert prod_login.status_code == 200
        prod_cookies = _set_cookie_headers_by_name(prod_login)
        prod_sess = prod_cookies["floodpred_session"].lower()
        prod_csrf = prod_cookies["floodpred_csrf"].lower()

        assert "httponly" in prod_sess
        assert "samesite=lax" in prod_sess
        assert "; secure" in prod_sess

        assert "httponly" not in prod_csrf
        assert "samesite=lax" in prod_csrf
        assert "; secure" in prod_csrf


def test_r2_cookie_authenticated_post_and_put_enforce_double_submit_csrf(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", True, raising=False)

    with TestClient(app) as client:
        login_res = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert login_res.status_code == 200
        csrf_token = client.cookies.get("floodpred_csrf")
        assert csrf_token

        # Safe GET works via session cookie without X-CSRF-Token
        me_res = client.get("/api/auth/me")
        assert me_res.status_code == 200
        assert me_res.json()["username"] == "admin"

        alert_payload = {
            "district_id": "barpeta",
            "level": "high",
            "expected_level": "6.8 m",
            "action": "Stage rescue boats and notify embankments",
        }

        # Cookie-authenticated POST without X-CSRF-Token -> 403
        no_csrf_post = client.post("/api/alerts", json=alert_payload)
        assert no_csrf_post.status_code == 403

        # Cookie-authenticated POST with mismatched X-CSRF-Token -> 403
        bad_csrf_post = client.post(
            "/api/alerts",
            json=alert_payload,
            headers={"X-CSRF-Token": "wrong-csrf-token-value"},
        )
        assert bad_csrf_post.status_code == 403

        # Cookie-authenticated POST with matching X-CSRF-Token -> 201
        ok_csrf_post = client.post(
            "/api/alerts",
            json=alert_payload,
            headers={"X-CSRF-Token": csrf_token},
        )
        assert ok_csrf_post.status_code == 201
        assert ok_csrf_post.json()["district"] == "Barpeta"

        # Cookie-authenticated PUT /api/admin/config without CSRF -> 403; with CSRF -> 200
        no_csrf_put = client.put("/api/admin/config", json={"alert_threshold": 72})
        assert no_csrf_put.status_code == 403

        ok_csrf_put = client.put(
            "/api/admin/config",
            json={"alert_threshold": 72},
            headers={"X-CSRF-Token": csrf_token},
        )
        assert ok_csrf_put.status_code == 200
        assert ok_csrf_put.json()["alert_threshold"] == 72


def test_r2_bearer_authenticated_post_succeeds_without_csrf(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", True, raising=False)

    admin_token = create_access_token({"sub": "admin", "role": "admin", "typ": "access"})
    with TestClient(app) as client:
        res_post = client.post(
            "/api/alerts",
            json={
                "district_id": "cachar",
                "level": "moderate",
                "expected_level": "5.3 m",
                "action": "Monitor Barak gauge closely",
            },
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert res_post.status_code == 201

        res_put = client.put(
            "/api/admin/config",
            json={"alert_threshold": 68},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert res_put.status_code == 200


def test_r2_bearer_header_wins_when_both_bearer_and_cookie_present(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", True, raising=False)

    admin_token = create_access_token({"sub": "admin", "role": "admin", "typ": "access"})
    user_token = create_access_token({"sub": "user", "role": "user", "typ": "access"})

    # Cookie has regular 'user', Bearer header has 'admin' -> Bearer ('admin') wins and needs no CSRF
    with TestClient(app, cookies={"floodpred_session": user_token}) as client:
        me_res = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert me_res.status_code == 200
        assert me_res.json()["username"] == "admin"

        post_res = client.post(
            "/api/alerts",
            json={
                "district_id": "baksa",
                "level": "moderate",
                "expected_level": "5.4 m",
                "action": "Routine embankment patrol",
            },
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert post_res.status_code == 201

    # Reverse: Cookie has 'admin', Bearer header has 'user' -> Bearer ('user') wins
    with TestClient(app, cookies={"floodpred_session": admin_token}) as client:
        me_rev = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {user_token}"},
        )
        assert me_rev.status_code == 200
        assert me_rev.json()["username"] == "user"


def test_r2_logout_clears_session_and_csrf_cookies_in_both_modes(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", True, raising=False)

    with TestClient(app) as client:
        login_res = client.post(
            "/api/auth/login",
            json={"username": "user", "password": "user123"},
        )
        assert login_res.status_code == 200
        assert client.get("/api/auth/me").status_code == 200

        logout_res = client.post("/api/auth/logout")
        assert logout_res.status_code == 200
        logout_cookies = _set_cookie_headers_by_name(logout_res)
        assert "floodpred_session" in logout_cookies
        assert "floodpred_csrf" in logout_cookies
        assert "max-age=0" in logout_cookies["floodpred_session"].lower()
        assert "max-age=0" in logout_cookies["floodpred_csrf"].lower()

        # Subsequent request using client cookie jar is unauthenticated
        assert client.get("/api/auth/me").status_code == 401

    # Also works cleanly when AUTH_COOKIE_MODE=False
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", False, raising=False)
    with TestClient(app) as client:
        logout_bearer_mode = client.post("/api/auth/logout")
        assert logout_bearer_mode.status_code == 200


def test_r2_password_reset_token_in_session_cookie_rejected_401(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", True, raising=False)

    reset_token = create_password_reset_token("admin")
    with TestClient(
        app,
        cookies={"floodpred_session": reset_token, "floodpred_csrf": "csrf-val"},
    ) as client:
        me_res = client.get("/api/auth/me")
        assert me_res.status_code == 401
        assert "Invalid token type" in me_res.json()["detail"]

        admin_res = client.get("/api/admin/users")
        assert admin_res.status_code == 401

        post_res = client.post(
            "/api/alerts",
            json={
                "district_id": "barpeta",
                "level": "high",
                "expected_level": "6.5 m",
                "action": "Test",
            },
            headers={"X-CSRF-Token": "csrf-val"},
        )
        assert post_res.status_code == 401


def test_r2_expired_jwt_in_session_cookie_rejected_401(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "AUTH_COOKIE_MODE", True, raising=False)

    expired_token = create_access_token(
        {"sub": "admin", "role": "admin", "typ": "access"},
        expires_delta=timedelta(seconds=-30),
    )
    with TestClient(
        app,
        cookies={"floodpred_session": expired_token, "floodpred_csrf": "csrf-val"},
    ) as client:
        me_res = client.get("/api/auth/me")
        assert me_res.status_code == 401

        post_res = client.post(
            "/api/alerts",
            json={
                "district_id": "barpeta",
                "level": "high",
                "expected_level": "6.5 m",
                "action": "Test",
            },
            headers={"X-CSRF-Token": "csrf-val"},
        )
        assert post_res.status_code == 401


def test_r2_cors_wildcard_with_auth_cookie_mode_raises_value_error():
    from backend.main import validate_cors_origins

    with pytest.raises(ValueError, match="CORS_ORIGINS"):
        Settings(_env_file=None, AUTH_COOKIE_MODE=True, CORS_ORIGINS="*")

    with pytest.raises(ValueError, match="CORS_ORIGINS"):
        Settings(_env_file=None, AUTH_COOKIE_MODE=True, CORS_ORIGINS="http://localhost:5173, *")

    with pytest.raises(ValueError, match="CORS_ORIGINS"):
        validate_cors_origins(["*"], auth_cookie_mode=True)

    explicit = Settings(
        _env_file=None,
        AUTH_COOKIE_MODE=True,
        CORS_ORIGINS="http://localhost:5173, https://floodpred.assam.gov.in",
    )
    assert explicit.AUTH_COOKIE_MODE is True
    assert validate_cors_origins(["http://localhost:5173"], auth_cookie_mode=True) == ["http://localhost:5173"]
