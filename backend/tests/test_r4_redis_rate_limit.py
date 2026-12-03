"""Tests for R4: parametrised rate-limiter contract across InMemoryRateLimiter & RedisRateLimiter,
atomic Lua window semantics with FakeClock, Redis outage graceful fallback, and /api/health reporting."""
from __future__ import annotations

import logging

import fakeredis
from fastapi.testclient import TestClient
import pytest
import redis

from backend.config import Settings, get_settings
from backend.main import app
import backend.rate_limit as rate_limit_module
from backend.rate_limit import InMemoryRateLimiter, RateLimiterBackend


class FakeClock:
    def __init__(self, initial: float = 10_000.0) -> None:
        self.now = initial

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def _build_limiter(backend_kind: str, clock: FakeClock) -> RateLimiterBackend:
    if backend_kind == "memory":
        return InMemoryRateLimiter(clock=clock)
    if backend_kind == "redis":
        RedisRateLimiter = getattr(rate_limit_module, "RedisRateLimiter")
        fake_client = fakeredis.FakeRedis()
        return RedisRateLimiter(fake_client, clock=clock)
    raise ValueError(f"Unknown backend_kind: {backend_kind}")


@pytest.mark.parametrize("backend_kind", ["memory", "redis"])
def test_r4_contract_fake_clock_window_expiry_and_retry_after(backend_kind: str):
    clock = FakeClock(500.0)
    limiter = _build_limiter(backend_kind, clock)
    assert isinstance(limiter, RateLimiterBackend)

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

    # Advance past window (another 35.1s -> 60.1s elapsed) -> allowed again
    clock.advance(35.1)
    allowed, retry_after = limiter.check("predict", "198.51.100.10", max_attempts=3, window_seconds=60)
    assert allowed is True
    assert retry_after == 0


@pytest.mark.parametrize("backend_kind", ["memory", "redis"])
def test_r4_contract_login_ip_username_keying_and_retry_after_header(backend_kind: str, monkeypatch):
    clock = FakeClock(2_000.0)
    limiter = _build_limiter(backend_kind, clock)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)

    with TestClient(app) as client:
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

        # Configured login limit is 6 -> first 6 return 401, remaining 2 return 429
        assert statuses == [401, 401, 401, 401, 401, 401, 429, 429]
        assert last_429 is not None
        assert int(last_429.headers["Retry-After"]) == 60

        # Distinct username from the same IP has an independent (ip, username) bucket
        other_res = client.post(
            "/api/auth/login",
            json={"username": "user", "password": "user123"},
        )
        assert other_res.status_code == 200

        # Advance clock past 60s window -> 'admin' login from same IP succeeds again
        clock.advance(61.0)
        admin_ok = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
        )
        assert admin_ok.status_code == 200


@pytest.mark.parametrize("backend_kind", ["memory", "redis"])
def test_r4_contract_endpoint_bucket_separation_and_reset(backend_kind: str, monkeypatch):
    clock = FakeClock(3_000.0)
    limiter = _build_limiter(backend_kind, clock)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)

    with TestClient(app) as client:
        # Exhaust forgot_password bucket (limit=5)
        fp_statuses = [
            client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"}).status_code
            for _ in range(7)
        ]
        assert fp_statuses == [200, 200, 200, 200, 200, 429, 429]

        # Login and register buckets remain unaffected for the same client IP
        login_res = client.post(
            "/api/auth/login",
            json={"username": "user", "password": "user123"},
        )
        assert login_res.status_code == 200

        reg_user = f"r4_sep_{backend_kind}"
        reg_res = client.post(
            "/api/auth/register",
            json={
                "username": reg_user,
                "email": f"{reg_user}@example.com",
                "password": "ValidPassword123!",
            },
        )
        assert reg_res.status_code == 201

        # reset() clears state so forgot_password succeeds immediately
        limiter.reset()
        after_reset = client.post(
            "/api/auth/forgot-password",
            json={"email": "nobody@example.com"},
        )
        assert after_reset.status_code == 200


@pytest.mark.parametrize("backend_kind", ["memory", "redis"])
def test_r4_contract_trusted_vs_untrusted_x_forwarded_for(backend_kind: str, monkeypatch):
    clock = FakeClock(4_000.0)
    limiter = _build_limiter(backend_kind, clock)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)

    # Untrusted proxy: rotating X-Forwarded-For must NOT bypass per-(ip, username) limit
    monkeypatch.delenv("TRUSTED_PROXIES", raising=False)
    with TestClient(app) as client:
        statuses = [
            client.post(
                "/api/auth/login",
                json={"username": "admin", "password": "wrongpassword"},
                headers={"X-Forwarded-For": f"203.0.113.{i + 1}"},
            ).status_code
            for i in range(8)
        ]
        assert statuses == [401, 401, 401, 401, 401, 401, 429, 429]

    # Trusted proxy: distinct X-Forwarded-For IPs map to independent buckets
    limiter.reset()
    monkeypatch.setenv("TRUSTED_PROXIES", "testclient,127.0.0.1")
    with TestClient(app) as client:
        for _ in range(7):
            res_ip1 = client.post(
                "/api/auth/login",
                json={"username": "admin", "password": "wrongpassword"},
                headers={"X-Forwarded-For": "198.51.100.1"},
            )
        assert res_ip1.status_code == 429

        res_ip2 = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin123"},
            headers={"X-Forwarded-For": "198.51.100.2"},
        )
        assert res_ip2.status_code == 200


def test_r4_healthy_redis_health_endpoint_and_short_timeouts(monkeypatch):
    cfg_check = Settings(_env_file=None)
    assert cfg_check.RATE_LIMIT_BACKEND == "memory"
    assert cfg_check.REDIS_URL == "redis://localhost:6379/0"

    create_redis_client = getattr(rate_limit_module, "create_redis_client")
    real_client = create_redis_client("redis://127.0.0.1:6379/0")
    conn_kwargs = real_client.connection_pool.connection_kwargs
    assert conn_kwargs["socket_timeout"] <= 0.1
    assert conn_kwargs["socket_connect_timeout"] <= 0.1

    RedisRateLimiter = getattr(rate_limit_module, "RedisRateLimiter")
    limiter = RedisRateLimiter(fakeredis.FakeRedis())
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)

    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        data = health.json()
        assert data["rateLimiterBackend"] == "redis"
        assert data["rateLimiterDegraded"] is False
        assert data["status"] == "ok"


def test_r4_redis_runtime_outage_falls_back_to_memory_never_fails_open(monkeypatch, caplog):
    RedisRateLimiter = getattr(rate_limit_module, "RedisRateLimiter")
    clock = FakeClock(5_000.0)
    broken_redis = fakeredis.FakeRedis()

    def _boom(*_args, **_kwargs):
        raise redis.ConnectionError("Simulated Redis runtime outage")

    monkeypatch.setattr(broken_redis, "eval", _boom)
    limiter = RedisRateLimiter(broken_redis, clock=clock)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", limiter)

    with caplog.at_level(logging.ERROR, logger="rate_limit"):
        with TestClient(app) as client:
            # Fire 8 failed logins during Redis outage -> MUST still enforce limit=6 via memory fallback!
            statuses = [
                client.post(
                    "/api/auth/login",
                    json={"username": "admin", "password": "wrongpassword"},
                ).status_code
                for _ in range(8)
            ]
            assert statuses == [401, 401, 401, 401, 401, 401, 429, 429]

            health = client.get("/api/health")
            assert health.status_code == 200
            h_json = health.json()
            assert h_json["rateLimiterBackend"] == "memory"
            assert h_json["rateLimiterDegraded"] is True
            assert h_json["status"] == "degraded"

    assert any("Redis" in rec.message for rec in caplog.records)


def test_r4_redis_startup_outage_falls_back_to_memory_and_marks_health_degraded(monkeypatch, caplog):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "RATE_LIMIT_BACKEND", "redis", raising=False)
    monkeypatch.setattr(cfg, "REDIS_URL", "redis://127.0.0.1:63998/0", raising=False)
    monkeypatch.setattr(rate_limit_module, "_configured_signature", ("memory", ""), raising=False)
    monkeypatch.setattr(rate_limit_module, "_default_limiter", InMemoryRateLimiter())

    with caplog.at_level(logging.ERROR, logger="rate_limit"):
        with TestClient(app) as client:
            health = client.get("/api/health")
            assert health.status_code == 200
            data = health.json()
            assert data["rateLimiterBackend"] == "memory"
            assert data["rateLimiterDegraded"] is True
            assert data["status"] == "degraded"

            # Verify fallback limiter is actively enforcing (never fail-open!)
            statuses = [
                client.post(
                    "/api/auth/login",
                    json={"username": "admin", "password": "wrongpassword"},
                ).status_code
                for _ in range(7)
            ]
            assert statuses == [401, 401, 401, 401, 401, 401, 429]

    assert any("Redis" in rec.message for rec in caplog.records)
