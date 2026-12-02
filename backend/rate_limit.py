"""Configurable rate limiting for authentication and prediction endpoints.

``InMemoryRateLimiter`` is intended for single-process deployments and local
development only: bucket state lives in process memory and is NOT shared across
multiple Gunicorn/Uvicorn workers or containers. For multi-worker production,
provide a ``RedisRateLimiter`` implementing ``RateLimiterBackend`` and register
it via ``set_rate_limiter(...)``.
"""
from __future__ import annotations

import ipaddress
import math
import os
import time
from typing import Callable, Protocol, runtime_checkable

from fastapi import HTTPException, Request, status

from backend.config import get_settings


# (max_attempts, window_seconds) per endpoint class
BUCKET_LIMITS: dict[str, tuple[int, int]] = {
    "login": (6, 60),           # Per-(ip, normalized_username) limit
    "login_ip": (20, 60),       # Higher per-IP ceiling across usernames
    "register": (8, 60),
    "forgot_password": (5, 60),
    "reset_password": (6, 60),
    "predict": (60, 60),        # Reusable bucket for /api/predict endpoints
}


@runtime_checkable
class RateLimiterBackend(Protocol):
    """Protocol for pluggable rate-limiter backends (in-memory, Redis, etc.)."""

    def check(
        self,
        bucket: str,
        key: str,
        max_attempts: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        """Record/check an attempt. Returns ``(allowed, retry_after_seconds)``."""
        ...

    def reset(self) -> None:
        """Clear all recorded rate-limit state."""
        ...


class InMemoryRateLimiter:
    """Single-process sliding-window rate limiter with injectable clock.

    NOTE: Single-process only — state is not shared across OS processes.
    Replace with a Redis-backed ``RateLimiterBackend`` in multi-worker deployments.
    """

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self.clock = clock
        self._buckets: dict[tuple[str, str], list[float]] = {}

    def check(
        self,
        bucket: str,
        key: str,
        max_attempts: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        now = self.clock()
        composite_key = (bucket, key)
        existing = self._buckets.get(composite_key)
        if existing:
            active = [ts for ts in existing if now - ts < window_seconds]
        else:
            active = []

        if not active:
            self._buckets.pop(composite_key, None)

        if len(active) >= max_attempts:
            oldest = active[0]
            remaining = window_seconds - (now - oldest)
            retry_after = max(1, math.ceil(remaining))
            self._buckets[composite_key] = active
            return False, retry_after

        active.append(now)
        self._buckets[composite_key] = active
        return True, 0

    def reset(self) -> None:
        self._buckets.clear()


_default_limiter: RateLimiterBackend = InMemoryRateLimiter()


def get_rate_limiter() -> RateLimiterBackend:
    return _default_limiter


def set_rate_limiter(limiter: RateLimiterBackend) -> None:
    global _default_limiter
    _default_limiter = limiter


def reset_rate_limiter() -> None:
    _default_limiter.reset()


def _is_trusted_proxy(direct_host: str, trusted_raw: str) -> bool:
    if not trusted_raw or not direct_host:
        return False
    entries = [entry.strip() for entry in trusted_raw.split(",") if entry.strip()]
    if not entries:
        return False
    if "*" in entries or direct_host in entries:
        return True
    try:
        host_ip = ipaddress.ip_address(direct_host)
    except ValueError:
        return False
    for entry in entries:
        if "/" in entry:
            try:
                if host_ip in ipaddress.ip_network(entry, strict=False):
                    return True
            except ValueError:
                continue
    return False


def get_client_ip(request: Request) -> str:
    """Resolve client IP, honouring ``X-Forwarded-For`` ONLY from trusted proxies."""
    direct_host = request.client.host if request.client and request.client.host else "unknown"
    trusted_raw = str(
        getattr(get_settings(), "TRUSTED_PROXIES", "") or os.getenv("TRUSTED_PROXIES", "")
    )
    if _is_trusted_proxy(direct_host, trusted_raw):
        xff = request.headers.get("x-forwarded-for", "")
        if xff:
            first_hop = xff.split(",")[0].strip()
            if first_hop:
                return first_hop
    return direct_host


def _raise_429(retry_after: int) -> None:
    raise HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail=f"Too many attempts. Try again in {retry_after} seconds.",
        headers={"Retry-After": str(retry_after)},
    )


def enforce_rate_limit(
    request: Request,
    bucket: str,
    *,
    username: str | None = None,
) -> None:
    """Enforce endpoint-specific rate limits and raise HTTP 429 with ``Retry-After``."""
    limiter = get_rate_limiter()
    client_ip = get_client_ip(request)

    if bucket == "login":
        norm_username = (username or "").strip().lower()
        user_max, user_window = BUCKET_LIMITS["login"]
        allowed_user, retry_user = limiter.check(
            "login",
            f"{client_ip}:{norm_username}",
            max_attempts=user_max,
            window_seconds=user_window,
        )
        if not allowed_user:
            _raise_429(retry_user)

        ip_max, ip_window = BUCKET_LIMITS["login_ip"]
        allowed_ip, retry_ip = limiter.check(
            "login_ip",
            client_ip,
            max_attempts=ip_max,
            window_seconds=ip_window,
        )
        if not allowed_ip:
            _raise_429(retry_ip)
        return

    max_attempts, window_seconds = BUCKET_LIMITS[bucket]
    allowed, retry_after = limiter.check(
        bucket,
        client_ip,
        max_attempts=max_attempts,
        window_seconds=window_seconds,
    )
    if not allowed:
        _raise_429(retry_after)
