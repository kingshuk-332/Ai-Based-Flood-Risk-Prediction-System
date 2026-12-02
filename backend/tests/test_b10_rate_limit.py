"""Tests for B10: rate limiter protocol, bucket separation, (ip, username) keying, fake clock expiry, Retry-After, and TRUSTED_PROXIES."""
from __future__ import annotations

from fastapi.testclient import TestClient

from backend.main import app
from backend.rate_limit import (
    InMemoryRateLimiter,
    RateLimiterBackend,
    enforce_rate_limit,
    get_rate_limiter,
)
import backend.rate_limit as rate_limit_module


class FakeClock:
    def __init__(self, initial: float = 1000.0) -> None:
        self.now = initial

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def test_b10_protocol_and_fake_clock_window_expiry():
    clock = FakeClock(500.0)
    limiter = InMemoryRateLimiter(clock=clock)
    assert isinstance(limiter, RateLimiterBackend)

    # Allow 3 attempts in a 60s window
    for _ in range(3):
        allowed, retry_after = limiter.check("predict", "198.51.100.10", max_attempts=3, window_seconds=60)
        assert allowed is True
        assert retry_after == 0

    # 4th attempt at t=500 -> blocked with Retry-After=60
    allowed, retry_after = limiter.check("predict", "198.51.100.10", max_attempts=3, window_seconds=60)
    assert allowed is False
    assert retry_after == 60

    # Advance 25s -> still blocked with Retry-After=35
    clock.advance(25.0)
    allowed, retry_after = limiter.check("predict", "198.51.100.10", max_attempts=3, window_seconds=60)
    assert allowed is False
    assert retry_after == 35

    # Advance past window (another 35.1s) -> allowed again!
    clock.advance(35.1)
    allowed, retry_after = limiter.check("predict", "198.51.100.10", max_attempts=3, window_seconds=60)
    assert allowed is True
    assert retry_after == 0

    # Verify predict bucket is exposed for reuse
    assert "predict" in rate_limit_module.BUCKET_LIMITS
    assert callable(enforce_rate_limit)


def test_b10_login_ip_username_isolation_and_retry_after_header(monkeypatch):
    clock = FakeClock(2000.0)
    limiter = InMemoryRateLimiter(clock=clock)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)

    with TestClient(app) as client:
        # 8 rapid failed logins for 'admin' -> hits 429 with Retry-After header
        statuses = []
        last_429 = None
        for _ in range(8):
            res = client.post(
                "/api/auth/login",
                json={"username": "admin", "password": "wrongpassword"},
            )
            statuses.append(res.status_code)
            if res.status_code == 429:
                last_429 = res

        assert 429 in statuses
        assert last_429 is not None
        assert "Retry-After" in last_429.headers
        assert int(last_429.headers["Retry-After"]) > 0

        # Another username from the SAME IP still succeeds!
        other_user_res = client.post(
            "/api/auth/login",
            json={"username": "user", "password": "user123"},
        )
        assert other_user_res.status_code == 200

        # Advance clock past window -> 'admin' login from same IP succeeds again!
        clock.advance(61.0)
        admin_ok = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert admin_ok.status_code == 200


def test_b10_endpoint_bucket_separation(monkeypatch):
    clock = FakeClock(3000.0)
    limiter = InMemoryRateLimiter(clock=clock)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)

    with TestClient(app) as client:
        # Exhaust forgot_password bucket for this IP
        hit_429 = False
        for _ in range(10):
            res = client.post(
                "/api/auth/forgot-password",
                json={"email": "nobody@example.com"},
            )
            if res.status_code == 429:
                hit_429 = True
                assert int(res.headers["Retry-After"]) > 0
                break
        assert hit_429 is True

        # Login and register buckets remain unaffected for the same IP!
        login_res = client.post(
            "/api/auth/login",
            json={"username": "user", "password": "user123"},
        )
        assert login_res.status_code == 200

        reg_res = client.post(
            "/api/auth/register",
            json={
                "username": "bucket_sep_user",
                "email": "bucket_sep@example.com",
                "password": "ValidPassword123!",
            },
        )
        assert reg_res.status_code == 201


def test_b10_trusted_vs_untrusted_x_forwarded_for(monkeypatch):
    clock = FakeClock(4000.0)
    limiter = InMemoryRateLimiter(clock=clock)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)
    assert get_rate_limiter() is limiter

    # 1. Untrusted proxy (TRUSTED_PROXIES unset): spoofing different X-Forwarded-For
    # headers MUST NOT bypass per-(ip, username) rate limiting!
    monkeypatch.delenv("TRUSTED_PROXIES", raising=False)
    with TestClient(app) as client:
        spoofed_statuses = []
        for i in range(8):
            res = client.post(
                "/api/auth/login",
                json={"username": "admin", "password": "wrongpassword"},
                headers={"X-Forwarded-For": f"203.0.113.{i + 1}"},
            )
            spoofed_statuses.append(res.status_code)
        assert 429 in spoofed_statuses

    # 2. Trusted proxy (TRUSTED_PROXIES matches TestClient host 'testclient'):
    # X-Forwarded-For IS honoured so distinct client IPs get distinct buckets!
    limiter.reset()
    monkeypatch.setenv("TRUSTED_PROXIES", "testclient,127.0.0.1")
    with TestClient(app) as client:
        for _ in range(8):
            res_ip1 = client.post(
                "/api/auth/login",
                json={"username": "admin", "password": "wrongpassword"},
                headers={"X-Forwarded-For": "198.51.100.1"},
            )
        assert res_ip1.status_code == 429

        # Same 'admin' username from a DIFFERENT forwarded client IP still succeeds!
        res_ip2 = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
                headers={"X-Forwarded-For": "198.51.100.2"},
        )
        assert res_ip2.status_code == 200
