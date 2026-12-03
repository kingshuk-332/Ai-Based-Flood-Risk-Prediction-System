"""Tests for B12: pinned scikit-learn matching canonical artifact, dev-dependency split,
clean lockfile closures, and CI workflow verification."""
from __future__ import annotations

import re
from pathlib import Path

from backend.config import PROJECT_ROOT
from ml.artifact import load_artifact


PIN_LINE_RE = re.compile(
    r"^([A-Za-z0-9_.-]+(?:\[[A-Za-z0-9_,.-]+\])?)==([^\s;#]+)(?:\s*;\s*.+)?$"
)


def _non_comment_lines(path: Path) -> list[str]:
    lines: list[str] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        cleaned = raw.strip()
        if cleaned and not cleaned.startswith("#"):
            lines.append(cleaned)
    return lines


def _parse_exact_pins(lines: list[str]) -> dict[str, str]:
    pins: dict[str, str] = {}
    for line in lines:
        match = PIN_LINE_RE.match(line)
        if match:
            pkg_base = match.group(1).split("[")[0].lower().replace("_", "-")
            pins[pkg_base] = match.group(2)
    return pins


def test_b12_sklearn_pin_matches_artifact_and_added_packages_pinned():
    artifact = load_artifact(PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline.joblib")
    expected_sklearn = str(artifact["sklearn_version"])

    backend_lines = _non_comment_lines(PROJECT_ROOT / "backend" / "requirements.txt")
    ml_lines = _non_comment_lines(PROJECT_ROOT / "ml" / "requirements.txt")

    backend_pins = _parse_exact_pins(backend_lines)
    ml_pins = _parse_exact_pins(ml_lines)

    assert backend_pins.get("scikit-learn") == expected_sklearn, (
        f"Expected scikit-learn=={expected_sklearn} in backend/requirements.txt, got {backend_lines}"
    )
    assert ml_pins.get("scikit-learn") == expected_sklearn, (
        f"Expected scikit-learn=={expected_sklearn} in ml/requirements.txt, got {ml_lines}"
    )

    # Added runtime packages must be strictly pinned with ==
    assert "email-validator" in backend_pins, "email-validator must be pinned with == in backend/requirements.txt"
    assert "anyio" in backend_pins, "anyio must be pinned with == in backend/requirements.txt"
    assert "greenlet" in backend_pins, "greenlet must be pinned with == in backend/requirements.txt"
    assert "imbalanced-learn" in ml_pins, "imbalanced-learn must be pinned with == in ml/requirements.txt"


def test_b12_pytest_split_into_requirements_dev():
    ml_lines = _non_comment_lines(PROJECT_ROOT / "ml" / "requirements.txt")
    backend_lines = _non_comment_lines(PROJECT_ROOT / "backend" / "requirements.txt")

    for line in ml_lines + backend_lines:
        pkg_head = re.split(r"[=<>!~;\[\s]", line, maxsplit=1)[0].lower()
        assert not pkg_head.startswith("pytest"), f"Dev test runner {line!r} must not live in runtime requirements"

    dev_req = PROJECT_ROOT / "requirements-dev.txt"
    assert dev_req.is_file(), "Expected requirements-dev.txt at repository root"
    dev_lines = _non_comment_lines(dev_req)
    dev_pins = _parse_exact_pins(dev_lines)

    for required_dev_pkg in ("pytest", "pytest-asyncio", "pytest-randomly", "httpx"):
        assert required_dev_pkg in dev_pins, (
            f"Expected exact == pin for {required_dev_pkg} in requirements-dev.txt, got {dev_lines}"
        )


def test_b12_lockfiles_exist_with_exact_clean_closure():
    artifact = load_artifact(PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline.joblib")
    expected_sklearn = str(artifact["sklearn_version"])

    backend_lock = PROJECT_ROOT / "backend" / "requirements.lock"
    ml_lock = PROJECT_ROOT / "ml" / "requirements.lock"

    assert backend_lock.is_file(), "Missing backend/requirements.lock"
    assert ml_lock.is_file(), "Missing ml/requirements.lock"

    for lock_path in (backend_lock, ml_lock):
        lines = _non_comment_lines(lock_path)
        assert len(lines) >= 10, f"Expected full transitive closure in {lock_path}, got {len(lines)} lines"
        for line in lines:
            assert PIN_LINE_RE.match(line), f"Non-exact lockfile entry {line!r} in {lock_path}"
        pins = _parse_exact_pins(lines)
        assert pins.get("scikit-learn") == expected_sklearn
        assert "pytest" not in pins, f"pytest must not appear in runtime lockfile {lock_path}"
        assert "graphifyy" not in pins, f"Unrelated tool graphifyy leaked into {lock_path}"
        assert "tree-sitter" not in pins, f"Unrelated tool tree-sitter leaked into {lock_path}"

    backend_lock_pins = _parse_exact_pins(_non_comment_lines(backend_lock))
    for pkg in ("fastapi", "uvicorn", "sqlalchemy", "greenlet", "aiosqlite", "email-validator", "anyio", "httpx"):
        assert pkg in backend_lock_pins, f"Expected {pkg} in backend/requirements.lock"

    ml_lock_pins = _parse_exact_pins(_non_comment_lines(ml_lock))
    for pkg in ("pandas", "numpy", "scikit-learn", "joblib", "imbalanced-learn"):
        assert pkg in ml_lock_pins, f"Expected {pkg} in ml/requirements.lock"


def test_b12_ci_workflow_exists_and_runs_all_gates():
    ci_path = PROJECT_ROOT / ".github" / "workflows" / "ci.yml"
    assert ci_path.is_file(), "Missing .github/workflows/ci.yml"

    ci_text = ci_path.read_text(encoding="utf-8")
    assert "npm ci" in ci_text
    assert "npx eslint . --max-warnings=0" in ci_text
    assert "npx vite build" in ci_text
    assert "pytest" in ci_text
    assert "-W error::sklearn.exceptions.InconsistentVersionWarning" in ci_text
