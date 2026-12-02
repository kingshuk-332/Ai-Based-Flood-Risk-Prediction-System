"""Tests for B8: auth input validation, case-insensitive uniqueness, HTML escaping, and safe logging."""
from __future__ import annotations

import logging

import anyio
from fastapi.testclient import TestClient

from backend.main import app
import backend.services.email as email_service
from backend.services.email import send_password_reset_email


def test_b8_register_rejects_bad_email_html_username_and_oversized_inputs():
    with TestClient(app) as client:
        # Invalid email -> 422
        bad_email_res = client.post(
            "/api/auth/register",
            json={
                "username": "valid_user1",
                "email": "not-an-email",
                "password": "ValidPassword123!",
            },
        )
        assert bad_email_res.status_code == 422

        # HTML / disallowed characters in username -> 422
        html_user_res = client.post(
            "/api/auth/register",
            json={
                "username": "<b>x</b>",
                "email": "htmltest@example.com",
                "password": "ValidPassword123!",
            },
        )
        assert html_user_res.status_code == 422

        # > 128 char password -> 422
        long_pw_res = client.post(
            "/api/auth/register",
            json={
                "username": "valid_user2",
                "email": "longpw@example.com",
                "password": "A" * 129,
            },
        )
        assert long_pw_res.status_code == 422

        # > 120 char email -> 422
        long_local = "a" * 112
        long_email_res = client.post(
            "/api/auth/register",
            json={
                "username": "valid_user3",
                "email": f"{long_local}@example.com",
                "password": "ValidPassword123!",
            },
        )
        assert long_email_res.status_code == 422


def test_b8_normalises_and_rejects_case_variant_duplicate_username_and_email():
    with TestClient(app) as client:
        first_res = client.post(
            "/api/auth/register",
            json={
                "username": "  MixedCase.User_1  ",
                "email": "  MixedCase.User@Example.COM  ",
                "password": "ValidPassword123!",
            },
        )
        assert first_res.status_code == 201
        created_user = first_res.json()["user"]
        assert created_user["username"] == "mixedcase.user_1"
        assert created_user["email"] == "mixedcase.user@example.com"

        # Case-variant duplicate username -> 409
        dup_user_res = client.post(
            "/api/auth/register",
            json={
                "username": "MIXEDCASE.USER_1",
                "email": "other@example.com",
                "password": "ValidPassword123!",
            },
        )
        assert dup_user_res.status_code == 409

        # Case-variant duplicate email -> 409
        dup_email_res = client.post(
            "/api/auth/register",
            json={
                "username": "another_user",
                "email": "MIXEDCASE.USER@EXAMPLE.COM",
                "password": "ValidPassword123!",
            },
        )
        assert dup_email_res.status_code == 409

        # Also check seeded 'admin' case-variant collision -> 409
        dup_admin_res = client.post(
            "/api/auth/register",
            json={
                "username": "ADMIN",
                "email": "fresh_admin@example.com",
                "password": "ValidPassword123!",
            },
        )
        assert dup_admin_res.status_code == 409


def test_b8_email_html_escaping_and_no_raw_reset_token_logged(monkeypatch, caplog):
    captured_bodies: dict[str, str] = {}
    original_send = email_service._send_smtp_sync

    def _spy_send_smtp_sync(to_email: str, subject: str, text_body: str, html_body: str) -> bool:
        captured_bodies["to_email"] = to_email
        captured_bodies["subject"] = subject
        captured_bodies["text_body"] = text_body
        captured_bodies["html_body"] = html_body
        return original_send(to_email, subject, text_body, html_body)

    monkeypatch.setattr(email_service, "_send_smtp_sync", _spy_send_smtp_sync)

    malicious_username = '<script>alert("xss")</script>\r\nBcc: attacker@evil.example'
    secret_token = "SUPER_SECRET_RESET_JWT_TOKEN_987654321"

    with caplog.at_level(logging.DEBUG, logger="services.email"):
        ok = anyio.run(
            send_password_reset_email,
            "officer@assam.gov.in",
            malicious_username,
            secret_token,
        )

    assert ok is True
    html_body = captured_bodies["html_body"]
    text_body = captured_bodies["text_body"]

    # Raw HTML tags from username must be escaped in HTML body
    assert "<script>" not in html_body
    assert "&lt;script&gt;" in html_body
    assert "alert(&quot;xss&quot;)" in html_body

    # Header/line-break injection stripped from username in text body
    assert "\r\nBcc:" not in text_body

    # Raw reset token must NEVER appear in logs
    assert secret_token not in caplog.text
