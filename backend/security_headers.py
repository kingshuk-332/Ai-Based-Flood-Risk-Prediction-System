"""HTTP Security Headers middleware and shared CSP policy builder (R1).

Provides `build_csp_policy()` (mirroring the Vite `transformIndexHtml` build-time
CSP generator in `vite.config.js`) and `SecurityHeadersMiddleware` so FastAPI
responses enforce directives that HTML `<meta>` tags cannot express, including
`frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`, and
`Permissions-Policy`.
"""
from __future__ import annotations

import os
import re
from typing import Iterable

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

BASE_CONNECT_ORIGINS: tuple[str, ...] = (
    "'self'",
    "https://api.open-meteo.com",
    "https://flood-api.open-meteo.com",
    "https://geocoding-api.open-meteo.com",
    "https://nominatim.openstreetmap.org",
)

DEV_LOCAL_CONNECT_ORIGINS: tuple[str, ...] = (
    "http://localhost:8000",
    "http://127.0.0.1:8000",
)

STYLE_ORIGINS: tuple[str, ...] = (
    "'self'",
    "https://fonts.googleapis.com",
)

FONT_ORIGINS: tuple[str, ...] = (
    "'self'",
    "https://fonts.gstatic.com",
    "data:",
)

IMG_ORIGINS: tuple[str, ...] = (
    "'self'",
    "data:",
    "blob:",
    "https://*.tile.openstreetmap.org",
    "https://*.basemaps.cartocdn.com",
    "https://*.tile.opentopomap.org",
    "https://server.arcgisonline.com",
    "https://unpkg.com",
)

FRAME_ORIGINS: tuple[str, ...] = (
    "'self'",
    "https://www.youtube.com",
    "https://www.youtube-nocookie.com",
)

PERMISSIONS_POLICY_VALUE = "camera=(), microphone=(), geolocation=(self)"
REFERRER_POLICY_VALUE = "strict-origin-when-cross-origin"
CONTENT_TYPE_OPTIONS_VALUE = "nosniff"


def _dedupe_preserve_order(items: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    ordered: list[str] = []
    for raw in items:
        token = raw.strip()
        if not token or token == "*" or token in seen:
            continue
        seen.add(token)
        ordered.append(token)
    return ordered


def parse_extra_connect_src(raw_value: str | None) -> list[str]:
    """Parse space- or comma-separated extra connect-src origins, rejecting wildcards."""
    if not raw_value:
        return []
    tokens = [part.strip() for part in re.split(r"[\s,]+", raw_value) if part.strip()]
    for token in tokens:
        if token == "*":
            raise ValueError("Wildcard '*' is forbidden in VITE_CSP_CONNECT_SRC")
    return _dedupe_preserve_order(tokens)


def build_csp_policy(
    *,
    environment: str = "production",
    extra_connect_src: str | None = None,
    include_frame_ancestors: bool = True,
) -> str:
    """Build deterministic Content-Security-Policy string.

    In production (`environment != 'development'`), localhost/127.0.0.1 origins
    are excluded from `connect-src` unless explicitly supplied via
    `extra_connect_src` (`VITE_CSP_CONNECT_SRC`).
    """
    is_dev = environment.strip().lower() == "development"
    connect_origins: list[str] = list(BASE_CONNECT_ORIGINS)
    if is_dev:
        connect_origins.extend(DEV_LOCAL_CONNECT_ORIGINS)
    connect_origins.extend(parse_extra_connect_src(extra_connect_src))
    deduped_connect = _dedupe_preserve_order(connect_origins)

    style_directives: list[str] = (
        [f"style-src {' '.join(STYLE_ORIGINS)} 'unsafe-inline'"]
        if is_dev
        else [
            f"style-src {' '.join(STYLE_ORIGINS)}",
            f"style-src-elem {' '.join(STYLE_ORIGINS)}",
            "style-src-attr 'none'",
        ]
    )

    directives: list[str] = [
        "default-src 'self'",
        "script-src 'self'",
        *style_directives,
        f"font-src {' '.join(FONT_ORIGINS)}",
        f"img-src {' '.join(IMG_ORIGINS)}",
        f"frame-src {' '.join(FRAME_ORIGINS)}",
        "media-src 'self' blob:",
        "worker-src 'self' blob:",
        f"connect-src {' '.join(deduped_connect)}",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
    ]
    if include_frame_ancestors:
        directives.append("frame-ancestors 'none'")
    return "; ".join(directives)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach HTTP CSP and hardening headers to every FastAPI response."""

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        from backend.config import get_settings

        response = await call_next(request)
        current_env = os.getenv("ENVIRONMENT") or get_settings().ENVIRONMENT
        extra_connect = os.getenv("VITE_CSP_CONNECT_SRC", "")

        response.headers.setdefault(
            "Content-Security-Policy",
            build_csp_policy(
                environment=current_env,
                extra_connect_src=extra_connect,
                include_frame_ancestors=True,
            ),
        )
        response.headers.setdefault("X-Content-Type-Options", CONTENT_TYPE_OPTIONS_VALUE)
        response.headers.setdefault("Referrer-Policy", REFERRER_POLICY_VALUE)
        response.headers.setdefault("Permissions-Policy", PERMISSIONS_POLICY_VALUE)
        return response
