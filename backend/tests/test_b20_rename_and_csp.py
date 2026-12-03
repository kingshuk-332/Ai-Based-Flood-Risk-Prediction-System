"""Tests for B20: strict Content-Security-Policy in index.html, consistent FloodPred
branding across backend & frontend, one-time localStorage session migration in
AuthContext.jsx, updated architecture/API docs, CHANGELOG.md, and .gitignore."""
from __future__ import annotations

import json
import re

import anyio

from backend.config import PROJECT_ROOT
from backend.main import app
from backend.security_headers import build_csp_policy
import backend.services.email as email_service
from backend.services.email import send_password_reset_email


def _assert_strict_csp_directives(csp: str, *, expect_frame_ancestors: bool = False) -> None:
    directives = {}
    for part in csp.split(";"):
        part = part.strip()
        if not part:
            continue
        tokens = part.split()
        directives[tokens[0].lower()] = tokens[1:]

    assert directives.get("default-src") == ["'self'"]
    assert "'self'" in directives.get("script-src", [])
    assert "'unsafe-inline'" not in directives.get("script-src", []), "script-src must not allow unsafe-inline"
    assert "'unsafe-eval'" not in directives.get("script-src", []), "script-src must not allow unsafe-eval"
    assert directives.get("object-src") == ["'none'"]

    img_sources = " ".join(directives.get("img-src", []))
    assert "openstreetmap.org" in img_sources
    assert "cartocdn.com" in img_sources

    connect_sources = " ".join(directives.get("connect-src", []))
    assert "'self'" in connect_sources
    if expect_frame_ancestors:
        assert directives.get("frame-ancestors") == ["'none'"]


def test_b20_index_html_has_strict_csp():
    # R1 moved CSP generation from hardcoded index.html to build-time transformIndexHtml
    # in vite.config.js + HTTP SecurityHeadersMiddleware in backend/security_headers.py.
    vite_cfg = (PROJECT_ROOT / "vite.config.js").read_text(encoding="utf-8")
    assert "Content-Security-Policy" in vite_cfg
    assert "transformIndexHtml" in vite_cfg

    generated_csp = build_csp_policy(environment="production", include_frame_ancestors=True)
    _assert_strict_csp_directives(generated_csp, expect_frame_ancestors=True)

    dist_html_path = PROJECT_ROOT / "dist" / "index.html"
    if dist_html_path.is_file():
        dist_html = dist_html_path.read_text(encoding="utf-8")
        csp_match = re.search(
            r'<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"',
            dist_html,
            flags=re.IGNORECASE,
        )
        assert csp_match is not None, "Expected Content-Security-Policy meta tag in built dist/index.html"
        _assert_strict_csp_directives(csp_match.group(1), expect_frame_ancestors=False)


def test_b20_floodpred_branding_in_main_email_and_package_json(monkeypatch):
    assert "FloodPred" in app.title
    assert "FloodGuard" not in app.title

    main_src = (PROJECT_ROOT / "backend" / "main.py").read_text(encoding="utf-8")
    email_src = (PROJECT_ROOT / "backend" / "services" / "email.py").read_text(encoding="utf-8")
    assert "FloodGuard" not in main_src
    assert "FloodGuard" not in email_src
    assert "FloodPred" in email_src

    pkg_data = json.loads((PROJECT_ROOT / "package.json").read_text(encoding="utf-8"))
    assert pkg_data["name"] == "floodpred"

    captured: dict[str, str] = {}

    def _capture_smtp(to_email: str, subject: str, text_body: str, html_body: str) -> bool:
        captured["subject"] = subject
        captured["text_body"] = text_body
        captured["html_body"] = html_body
        return True

    monkeypatch.setattr(email_service, "_send_smtp_sync", _capture_smtp)
    ok = anyio.run(
        send_password_reset_email,
        "responder@assam.gov.in",
        "responder_1",
        "reset_token_sample",
    )
    assert ok is True
    assert "FloodPred" in captured["subject"]
    assert "FloodGuard" not in captured["subject"]
    assert "FloodPred" in captured["text_body"]
    assert "FloodGuard" not in captured["text_body"]
    assert "FloodPred" in captured["html_body"]
    assert "FloodGuard" not in captured["html_body"]


def test_b20_auth_context_and_api_storage_migration():
    auth_ctx_text = (PROJECT_ROOT / "src" / "context" / "AuthContext.jsx").read_text(encoding="utf-8")
    api_js_text = (PROJECT_ROOT / "src" / "services" / "api.js").read_text(encoding="utf-8")

    # Primary key must be floodpred_auth, with automatic one-time migration from legacy floodguard_auth
    assert "'floodpred_auth'" in auth_ctx_text
    assert "'floodguard_auth'" in auth_ctx_text
    assert "localStorage.setItem(STORAGE_KEY" in auth_ctx_text
    assert "localStorage.removeItem(LEGACY_STORAGE_KEY)" in auth_ctx_text

    # API interceptor must also read floodpred_auth (with legacy fallback)
    assert "'floodpred_auth'" in api_js_text


def test_b20_docs_changelog_and_gitignore_complete():
    arch_md = (PROJECT_ROOT / "docs" / "ARCHITECTURE.md").read_text(encoding="utf-8")
    assert "localStorage" in arch_md
    assert "0.45" in arch_md and "0.55" in arch_md
    assert "off-season" in arch_md.lower()

    api_md = (PROJECT_ROOT / "docs" / "API.md").read_text(encoding="utf-8")
    for field_name in (
        "riverDischargeM3s",
        "rawModelProbability",
        "physicalFactor",
        "mlFactor",
        "inputQuality",
        "approximatedFeatures",
        "warnings",
        "isLive",
        "reason",
        "isMock",
        "422",
        "503",
        "429",
    ):
        assert field_name in api_md, f"Missing {field_name} in docs/API.md"

    readme_md = (PROJECT_ROOT / "README.md").read_text(encoding="utf-8")
    assert "FloodGuard Assam" not in readme_md
    assert "riverDischargeM3s" in readme_md

    changelog_path = PROJECT_ROOT / "CHANGELOG.md"
    assert changelog_path.is_file(), "Missing CHANGELOG.md"
    changelog_md = changelog_path.read_text(encoding="utf-8")
    for required_note in ("riverDischargeM3s", "422", "503", "404", "typ"):
        assert required_note in changelog_md, f"Missing {required_note} in CHANGELOG.md"

    gitignore_text = (PROJECT_ROOT / ".gitignore").read_text(encoding="utf-8")
    assert "graphify-out/" in gitignore_text
