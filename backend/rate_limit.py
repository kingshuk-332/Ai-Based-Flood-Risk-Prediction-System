"""Configurable rate limiting for authentication and prediction endpoints.

Supports both:
- ``InMemoryRateLimiter``: single-process sliding-window backend for local dev.
- ``RedisRateLimiter``: multi-worker sliding-window backend powered by an atomic
  Redis Lua script (``EVAL``) with <= 100 ms socket timeouts and automatic
  degradation fallback to ``InMemoryRateLimiter`` if Redis is unreachable at
  startup or during runtime checks (never failing open to unlimited requests).
"""
from __future__ import annotations

import ipaddress
import logging
import math
import os
import time
from typing import Any, Callable, Protocol, runtime_checkable
from urllib.parse import urlsplit, urlunsplit

from fastapi import HTTPException, Request, status
import redis
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from redis.retry import Retry

from backend.config import Settings, get_settings

logger = logging.getLogger("rate_limit")

REDIS_SOCKET_TIMEOUT_SECONDS = 0.08
REDIS_CONNECT_TIMEOUT_SECONDS = 0.08

# (max_attempts, window_seconds) per endpoint class
BUCKET_LIMITS: dict[str, tuple[int, int]] = {
    "login": (6, 60),           # Per-(ip, normalized_username) limit
    "login_ip": (20, 60),       # Higher per-IP ceiling across usernames
    "register": (8, 60),
    "forgot_password": (5, 60),
    "reset_password": (6, 60),
    "predict": (60, 60),        # Reusable bucket for /api/predict endpoints
}

# Atomic sliding-window Lua script executed inside Redis (single-threaded, race-free
# across concurrent OS worker processes). Expects:
#   KEYS[1] = bucket key
#   ARGV[1] = current timestamp in integer milliseconds (injected from caller clock)
#   ARGV[2] = window duration in integer milliseconds
#   ARGV[3] = max_attempts
#   ARGV[4] = unique request member identifier
# Returns: {allowed (0|1), retry_after_seconds (int), remaining_attempts (int)}
_SLIDING_WINDOW_LUA = """
local key = KEYS[1]
local now_ms = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local max_attempts = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now_ms - window_ms

redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local count = redis.call('ZCARD', key)

if count >= max_attempts then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local oldest_ms = tonumber(oldest[2]) or now_ms
    local remaining_ms = window_ms - (now_ms - oldest_ms)
    local retry_after = math.ceil(remaining_ms / 1000.0)
    if retry_after < 1 then
        retry_after = 1
    end
    redis.call('PEXPIRE', key, window_ms)
    return {0, retry_after, 0}
end

redis.call('ZADD', key, now_ms, member)
redis.call('PEXPIRE', key, window_ms)
local remaining_attempts = max_attempts - (count + 1)
return {1, 0, remaining_attempts}
"""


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
    Use ``RedisRateLimiter`` (``RATE_LIMIT_BACKEND=redis``) in multi-worker deployments.
    """

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self.clock = clock
        self._buckets: dict[tuple[str, str], list[float]] = {}

    @property
    def active_backend_name(self) -> str:
        return "memory"

    @property
    def is_degraded(self) -> bool:
        return False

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


def _redact_redis_url(redis_url: str) -> str:
    """Mask credentials in Redis URLs before logging."""
    try:
        parts = urlsplit(redis_url)
        if parts.password:
            host_port = parts.hostname or ""
            if parts.port:
                host_port = f"{host_port}:{parts.port}"
            user_prefix = f"{parts.username}:***@" if parts.username else ":***@"
            return urlunsplit((parts.scheme, f"{user_prefix}{host_port}", parts.path, parts.query, parts.fragment))
    except ValueError:
        return "<invalid-redis-url>"
    return redis_url


def create_redis_client(
    redis_url: str,
    *,
    socket_timeout: float = REDIS_SOCKET_TIMEOUT_SECONDS,
    socket_connect_timeout: float = REDIS_CONNECT_TIMEOUT_SECONDS,
) -> redis.Redis:
    """Create a Redis client with <= 100 ms socket/connect timeouts so outages never stall requests."""
    return redis.Redis.from_url(
        redis_url,
        socket_timeout=socket_timeout,
        socket_connect_timeout=socket_connect_timeout,
        retry=Retry(NoBackoff(), 0),
    )


class RedisRateLimiter:
    """Multi-worker sliding-window rate limiter backed by an atomic Redis Lua script.

    Automatically degrades to an internal ``InMemoryRateLimiter`` if Redis becomes
    unreachable at startup or mid-flight so endpoints never fail open to unlimited traffic.
    """

    def __init__(
        self,
        redis_client: Any,
        *,
        clock: Callable[[], float] = time.time,
        key_prefix: str = "floodpred:rl",
        initial_degraded: bool = False,
        probe_cooldown_seconds: float = 2.0,
    ) -> None:
        self._redis = redis_client
        self.clock = clock
        self.key_prefix = key_prefix
        self.probe_cooldown_seconds = probe_cooldown_seconds
        self._fallback = InMemoryRateLimiter(clock=clock)
        self._degraded = initial_degraded
        self._degraded_until = (self.clock() + probe_cooldown_seconds) if initial_degraded else 0.0
        self._seq = 0
        self.last_remaining: int | None = None

    @property
    def active_backend_name(self) -> str:
        return "memory" if self._degraded else "redis"

    @property
    def is_degraded(self) -> bool:
        return self._degraded

    def check(
        self,
        bucket: str,
        key: str,
        max_attempts: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        now = self.clock()
        if self._degraded and now < self._degraded_until:
            return self._fallback.check(bucket, key, max_attempts, window_seconds)

        now_ms = int(round(now * 1000.0))
        window_ms = max(1, int(round(window_seconds * 1000.0)))
        self._seq += 1
        member = f"{os.getpid()}:{time.perf_counter_ns()}:{self._seq}"
        redis_key = f"{self.key_prefix}:{bucket}:{key}"

        try:
            raw = self._redis.eval(
                _SLIDING_WINDOW_LUA,
                1,
                redis_key,
                now_ms,
                window_ms,
                int(max_attempts),
                member,
            )
            allowed = bool(int(raw[0]))
            retry_after = int(raw[1])
            self.last_remaining = int(raw[2])
            self._degraded = False
            self._degraded_until = 0.0
            return allowed, retry_after
        except (RedisError, OSError) as exc:
            logger.error(
                "Redis rate limiter check failed for bucket=%s; falling back to InMemoryRateLimiter: %s",
                bucket,
                exc,
            )
            self._degraded = True
            self._degraded_until = now + self.probe_cooldown_seconds
            return self._fallback.check(bucket, key, max_attempts, window_seconds)

    def reset(self) -> None:
        self._fallback.reset()
        if self._degraded:
            return
        try:
            keys = list(self._redis.scan_iter(match=f"{self.key_prefix}:*", count=200))
            if keys:
                self._redis.delete(*keys)
        except (RedisError, OSError) as exc:
            logger.error("Redis rate limiter reset failed; marking degraded: %s", exc)
            self._degraded = True
            self._degraded_until = self.clock() + self.probe_cooldown_seconds


_default_limiter: RateLimiterBackend = InMemoryRateLimiter()
_configured_signature: tuple[str, str] = ("memory", "")


def configure_rate_limiter(cfg: Settings | None = None) -> RateLimiterBackend:
    """Initialize the process-wide rate limiter from ``Settings``."""
    global _default_limiter, _configured_signature
    resolved = cfg or get_settings()
    backend_choice = (resolved.RATE_LIMIT_BACKEND or "memory").strip().lower()
    redis_url = resolved.REDIS_URL
    _configured_signature = (backend_choice, redis_url)

    if backend_choice == "redis":
        client = create_redis_client(redis_url)
        try:
            client.ping()
            _default_limiter = RedisRateLimiter(client)
        except (RedisError, OSError) as exc:
            logger.error(
                "Redis rate limiter unreachable at startup (%s); falling back to InMemoryRateLimiter: %s",
                _redact_redis_url(redis_url),
                exc,
            )
            _default_limiter = RedisRateLimiter(client, initial_degraded=True)
    else:
        _default_limiter = InMemoryRateLimiter()

    return _default_limiter


def ensure_configured_rate_limiter(cfg: Settings | None = None) -> RateLimiterBackend:
    """Reconfigure the rate limiter only when RATE_LIMIT_BACKEND / REDIS_URL changed."""
    resolved = cfg or get_settings()
    sig = ((resolved.RATE_LIMIT_BACKEND or "memory").strip().lower(), resolved.REDIS_URL)
    if sig != _configured_signature:
        return configure_rate_limiter(resolved)
    return _default_limiter


def get_rate_limiter() -> RateLimiterBackend:
    return _default_limiter


def set_rate_limiter(limiter: RateLimiterBackend) -> None:
    global _default_limiter
    _default_limiter = limiter


def reset_rate_limiter() -> None:
    _default_limiter.reset()


def get_rate_limiter_status() -> dict[str, Any]:
    """Return active backend name ('redis' | 'memory') and degradation flag for /api/health."""
    backend_name = getattr(_default_limiter, "active_backend_name", "memory")
    degraded = bool(getattr(_default_limiter, "is_degraded", False))
    return {
        "backend": backend_name,
        "degraded": degraded,
    }


_initial_settings = get_settings()
if (_initial_settings.RATE_LIMIT_BACKEND or "memory").strip().lower() == "redis":
    configure_rate_limiter(_initial_settings)
else:
    _configured_signature = ("memory", _initial_settings.REDIS_URL)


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
