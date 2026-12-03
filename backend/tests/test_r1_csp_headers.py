"""Tests for R1 & S1: HTTP security headers middleware, production vs development
CSP connect-src scoping, empirically tightened style-src* directives (zero 'unsafe-inline'),
Vite build-time CSP plugin parity, and nginx example."""
from __future__ import annotations

import json
import re
import shutil
import subprocess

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
    assert "'unsafe-inline'" not in nginx_text


def test_s1_style_src_tightened_no_unsafe_inline_and_vite_parity(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("VITE_CSP_CONNECT_SRC", raising=False)

    with TestClient(app) as client:
        resp = client.get("/api/health")

    prod_csp = resp.headers["Content-Security-Policy"]
    assert "'unsafe-inline'" not in prod_csp
    assert "'unsafe-eval'" not in prod_csp

    backend_directives = _parse_directives(prod_csp)
    expected_style_origins = ["'self'", "https://fonts.googleapis.com"]
    assert backend_directives.get("style-src") == expected_style_origins
    assert backend_directives.get("style-src-elem") == expected_style_origins
    assert backend_directives.get("style-src-attr") == ["'none'"]

    # Verify exact parity with scripts/csp-policy.mjs (re-exported by vite.config.js)
    vite_cfg_text = (PROJECT_ROOT / "vite.config.js").read_text(encoding="utf-8")
    assert "./scripts/csp-policy.mjs" in vite_cfg_text
    node_bin = shutil.which("node")
    assert node_bin is not None, "Expected node binary in PATH to verify vite.config.js CSP parity"
    has_vite_deps = (PROJECT_ROOT / "node_modules" / "vite").is_dir()
    js_entry = "./vite.config.js" if has_vite_deps else "./scripts/csp-policy.mjs"
    vite_res = subprocess.run(
        [
            node_bin,
            "--input-type=module",
            "-e",
            (
                f"import {{ buildCspPolicy }} from '{js_entry}';"
                "console.log(JSON.stringify({"
                "  prod: buildCspPolicy({ mode: 'production' }),"
                "  dev: buildCspPolicy({ mode: 'development' })"
                "}));"
            ),
        ],
        cwd=str(PROJECT_ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    vite_policies = json.loads(vite_res.stdout.strip())
    vite_prod_directives = _parse_directives(vite_policies["prod"])
    assert "'unsafe-inline'" not in vite_policies["prod"]
    assert vite_prod_directives.get("style-src") == expected_style_origins
    assert vite_prod_directives.get("style-src-elem") == expected_style_origins
    assert vite_prod_directives.get("style-src-attr") == ["'none'"]
    assert vite_prod_directives.get("script-src") == ["'self'"]

    # Development mode allows 'unsafe-inline' solely for Vite HMR <style> injection
    vite_dev_directives = _parse_directives(vite_policies["dev"])
    assert "'unsafe-inline'" in vite_dev_directives.get("style-src", [])
    backend_dev_directives = _parse_directives(build_csp_policy(environment="development"))
    assert "'unsafe-inline'" in backend_dev_directives.get("style-src", [])

    # Verify nginx.conf.example SPA CSP headers match the tightened style-src* directives
    nginx_text = (PROJECT_ROOT / "docs" / "deploy" / "nginx.conf.example").read_text(encoding="utf-8")
    spa_csp_matches = [
        m.group(1)
        for m in re.finditer(r'add_header\s+Content-Security-Policy\s+"([^"]+)"', nginx_text)
        if "script-src" in m.group(1)
    ]
    assert len(spa_csp_matches) >= 2
    for nginx_csp in spa_csp_matches:
        nginx_dir = _parse_directives(nginx_csp)
        assert nginx_dir.get("style-src") == expected_style_origins
        assert nginx_dir.get("style-src-elem") == expected_style_origins
        assert nginx_dir.get("style-src-attr") == ["'none'"]
        assert "'unsafe-inline'" not in nginx_csp

    # Verify committed empirical violation dataset exists and records 0 post-fix violations
    violations_path = PROJECT_ROOT / "docs" / "verification" / "csp" / "style-violations.json"
    assert violations_path.is_file(), "Missing docs/verification/csp/style-violations.json"
    dataset = json.loads(violations_path.read_text(encoding="utf-8"))
    assert len(dataset.get("passes", [])) >= 2
    assert dataset["passes"][0]["totalViolations"] == 13
    assert dataset["postFixVerification"]["totalViolations"] == 0
