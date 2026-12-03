"""Tests for R3: Python 3.12 & Node LTS standardization (.python-version, .nvmrc),
universal cross-platform lockfiles with PEP 508 markers (backend, ml, dev),
artifact pickle compatibility, and OS-matrix + browser-smoke GitHub Actions CI."""
from __future__ import annotations

import re
import warnings
from pathlib import Path

import pandas as pd
from sklearn.exceptions import InconsistentVersionWarning

from backend.config import PROJECT_ROOT
from ml.artifact import load_artifact


LOCK_ENTRY_RE = re.compile(
    r"^([A-Za-z0-9_.-]+(?:\[[A-Za-z0-9_,.-]+\])?)==([^\s;#]+)(?:\s*;\s*(.+))?$"
)


def _lock_entries(path: Path) -> list[tuple[str, str, str]]:
    entries: list[tuple[str, str, str]] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        cleaned = raw.strip()
        if not cleaned or cleaned.startswith("#"):
            continue
        match = LOCK_ENTRY_RE.match(cleaned)
        assert match is not None, f"Invalid lockfile line {cleaned!r} in {path.name}"
        pkg = match.group(1).split("[")[0].lower().replace("_", "-")
        ver = match.group(2)
        marker = match.group(3) or ""
        entries.append((pkg, ver, marker))
    return entries


def test_r3_python_version_and_nvmrc_files_and_readme():
    py_ver_file = PROJECT_ROOT / ".python-version"
    nvmrc_file = PROJECT_ROOT / ".nvmrc"

    assert py_ver_file.is_file(), "Missing .python-version at repository root"
    assert nvmrc_file.is_file(), "Missing .nvmrc at repository root"

    assert py_ver_file.read_text(encoding="utf-8").strip() == "3.12"
    assert nvmrc_file.read_text(encoding="utf-8").strip() in {"20", "22"}

    readme = (PROJECT_ROOT / "README.md").read_text(encoding="utf-8")
    assert "3.12" in readme, "README.md must document Python 3.12 standardization"
    assert nvmrc_file.read_text(encoding="utf-8").strip() in readme, (
        "README.md must document the standardized Node LTS version"
    )


def test_r3_universal_cross_platform_lockfiles_preserve_pep508_markers():
    backend_lock = PROJECT_ROOT / "backend" / "requirements.lock"
    ml_lock = PROJECT_ROOT / "ml" / "requirements.lock"
    dev_lock = PROJECT_ROOT / "requirements-dev.lock"

    assert backend_lock.is_file(), "Missing backend/requirements.lock"
    assert ml_lock.is_file(), "Missing ml/requirements.lock"
    assert dev_lock.is_file(), "Missing requirements-dev.lock"

    backend_entries = _lock_entries(backend_lock)
    ml_entries = _lock_entries(ml_lock)
    dev_entries = _lock_entries(dev_lock)

    backend_pkgs = {pkg: (ver, marker) for pkg, ver, marker in backend_entries}
    ml_pkgs = {pkg: (ver, marker) for pkg, ver, marker in ml_entries}
    dev_pkgs = {pkg: (ver, marker) for pkg, ver, marker in dev_entries}

    # Universal lockfiles must preserve platform-specific PEP 508 markers across OSes
    assert "uvloop" in backend_pkgs, "Expected uvloop with non-win32 marker in universal backend/requirements.lock"
    assert "win32" in backend_pkgs["uvloop"][1], (
        f"Expected sys_platform != 'win32' marker on uvloop, got {backend_pkgs['uvloop']}"
    )
    assert "cffi" in backend_pkgs and "PyPy" in backend_pkgs["cffi"][1], (
        f"Expected PyPy marker on cffi in backend/requirements.lock, got {backend_pkgs.get('cffi')}"
    )
    assert "uvloop" in ml_pkgs and "win32" in ml_pkgs["uvloop"][1], (
        f"Expected sys_platform != 'win32' marker on uvloop in ml/requirements.lock, got {ml_pkgs.get('uvloop')}"
    )
    assert "colorama" in dev_pkgs and "win32" in dev_pkgs["colorama"][1], (
        f"Expected win32 PEP 508 marker on colorama in requirements-dev.lock, got {dev_pkgs.get('colorama')}"
    )

    # R4 runtime dependency must be locked in backend/requirements.lock
    assert "redis" in backend_pkgs, "Expected redis in backend/requirements.lock"

    # Dev/test packages must be locked in requirements-dev.lock and absent from runtime locks
    for dev_only in ("pytest", "pytest-asyncio", "pytest-randomly", "fakeredis", "lupa", "playwright"):
        assert dev_only in dev_pkgs, f"Expected {dev_only} in requirements-dev.lock"
        assert dev_only not in backend_pkgs, f"Dev package {dev_only} leaked into backend/requirements.lock"
        assert dev_only not in ml_pkgs, f"Dev package {dev_only} leaked into ml/requirements.lock"


def test_r3_canonical_artifact_predicts_cleanly_without_sklearn_warnings():
    with warnings.catch_warnings():
        warnings.simplefilter("error", InconsistentVersionWarning)
        artifact = load_artifact(PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline.joblib")
        features = artifact["features"]
        sample_row = pd.DataFrame([{feat: 0.0 for feat in features}])
        probs = artifact["pipeline"].predict_proba(sample_row[features])
        assert probs.shape == (1, 2)
        assert 0.0 <= float(probs[0, 1]) <= 1.0


def test_r3_ci_workflow_uses_version_files_os_matrix_and_e2e_gates():
    ci_text = (PROJECT_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")

    assert "python-version-file" in ci_text and ".python-version" in ci_text
    assert "node-version-file" in ci_text and ".nvmrc" in ci_text
    assert "ubuntu-latest" in ci_text and "windows-latest" in ci_text
    assert "requirements-dev.lock" in ci_text
    assert "pip check" in ci_text
    assert "npm audit --omit=dev" in ci_text
    assert "csp_smoke.py" in ci_text
    assert "storage_migration_smoke.py" in ci_text
