"""Tests for R1: HTTP security headers middleware, production vs development
CSP connect-src scoping, Vite build-time CSP plugin parity, and nginx example."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.config import PROJECT_ROOT
from backend.main import app
from backend.security_headers import build_csp_policy, parse_extra_connect_src


def _parse_directives(csp_header: str) -> dict[str, list[str]]:
    parsed: dict[str, list[str]] = {}
    for segment in csp_header.split(";"):
        cleaned = segment.strip()
        if not cleaned:
            continue
        parts = cleaned.split()
        parsed[parts[0].lower()] = parts[1:]
    return parsed


def test_r1_api_responses_include_security_headers(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("VITE_CSP_CONNECT_SRC", raising=False)

    with TestClient(app) as client:
        resp = client.get("/api/health")

    assert resp.status_code in (200, 503)
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert resp.headers.get("Permissions-Policy") == "camera=(), microphone=(), geolocation=(self)"

    csp = resp.headers.get("Content-Security-Policy")
    assert csp is not None, "Expected Content-Security-Policy header on /api/health"
    directives = _parse_directives(csp)

    assert directives.get("default-src") == ["'self'"]
    assert directives.get("script-src") == ["'self'"]
    assert "'unsafe-inline'" not in directives["script-src"]
    assert "'unsafe-eval'" not in directives["script-src"]
    assert "*" not in directives["script-src"]
    assert directives.get("object-src") == ["'none'"]
    assert directives.get("base-uri") == ["'self'"]
    assert directives.get("form-action") == ["'self'"]
    assert directives.get("frame-ancestors") == ["'none'"]

    # Production CSP must NOT include localhost/127.0.0.1 unless explicitly configured
    connect_src = directives.get("connect-src", [])
    assert "'self'" in connect_src
    assert "http://localhost:8000" not in connect_src
    assert "http://127.0.0.1:8000" not in connect_src
    assert "ws://localhost:5173" not in connect_src


def test_r1_csp_connect_src_configurable_and_rejects_wildcard(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv(
        "VITE_CSP_CONNECT_SRC",
        "https://api.floodpred.assam.gov.in http://127.0.0.1:19876",
    )

    with TestClient(app) as client:
        resp = client.get("/api/health")

    directives = _parse_directives(resp.headers["Content-Security-Policy"])
    connect_src = directives["connect-src"]
    assert "https://api.floodpred.assam.gov.in" in connect_src
    assert "http://127.0.0.1:19876" in connect_src
    assert "http://localhost:8000" not in connect_src

    # Development mode includes localhost:8000 and 127.0.0.1:8000 by default
    dev_directives = _parse_directives(build_csp_policy(environment="development"))
    assert "http://localhost:8000" in dev_directives["connect-src"]
    assert "http://127.0.0.1:8000" in dev_directives["connect-src"]

    with pytest.raises(ValueError, match="Wildcard"):
        parse_extra_connect_src("*")


def test_r1_index_html_has_no_hardcoded_csp_and_nginx_example_complete():
    raw_index = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
    assert "http://localhost:8000" not in raw_index
    assert "ws://localhost:5173" not in raw_index

    vite_cfg = (PROJECT_ROOT / "vite.config.js").read_text(encoding="utf-8")
    assert "transformIndexHtml" in vite_cfg
    assert "VITE_CSP_CONNECT_SRC" in vite_cfg

    nginx_conf = PROJECT_ROOT / "docs" / "deploy" / "nginx.conf.example"
    assert nginx_conf.is_file(), "Missing docs/deploy/nginx.conf.example"
    nginx_text = nginx_conf.read_text(encoding="utf-8")
    assert "Content-Security-Policy" in nginx_text
    assert "frame-ancestors 'none'" in nginx_text
    assert "X-Content-Type-Options" in nginx_text
    assert "Referrer-Policy" in nginx_text
    assert "Permissions-Policy" in nginx_text
