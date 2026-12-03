"""Tests for S3: empirical recharts@2.15.4 verification artifacts, exact version pin,
Dependabot major-bump ignore rule, monthly security-audit GitHub Actions workflow,
and docs/SECURITY.md lifecycle governance table."""
from __future__ import annotations

import json
import yaml

from backend.config import PROJECT_ROOT


def test_s3_package_json_and_lockfile_pin_exact_recharts_2_15_4():
    pkg_json = json.loads((PROJECT_ROOT / "package.json").read_text(encoding="utf-8"))
    recharts_spec = pkg_json.get("dependencies", {}).get("recharts")
    assert recharts_spec == "2.15.4", (
        f"Expected exact pin '2.15.4' for dependencies.recharts in package.json, got {recharts_spec!r}"
    )

    lock_json = json.loads((PROJECT_ROOT / "package-lock.json").read_text(encoding="utf-8"))
    root_lock_spec = lock_json.get("packages", {}).get("", {}).get("dependencies", {}).get("recharts")
    installed_ver = lock_json.get("packages", {}).get("node_modules/recharts", {}).get("version")
    assert root_lock_spec == "2.15.4", (
        f"Expected package-lock.json root dependencies.recharts == '2.15.4', got {root_lock_spec!r}"
    )
    assert installed_ver == "2.15.4", (
        f"Expected node_modules/recharts version '2.15.4' in package-lock.json, got {installed_ver!r}"
    )


def test_s3_dependabot_yml_valid_and_ignores_recharts_v3_major():
    dependabot_path = PROJECT_ROOT / ".github" / "dependabot.yml"
    assert dependabot_path.is_file(), "Missing .github/dependabot.yml"

    raw_text = dependabot_path.read_text(encoding="utf-8")
    assert "docs/verification/deps/recharts-v3-spike.md" in raw_text, (
        ".github/dependabot.yml must reference docs/verification/deps/recharts-v3-spike.md in comments"
    )

    parsed = yaml.safe_load(raw_text)
    assert isinstance(parsed, dict) and parsed.get("version") == 2
    updates = parsed.get("updates", [])
    npm_updates = [u for u in updates if u.get("package-ecosystem") == "npm" and u.get("directory") == "/"]
    assert len(npm_updates) == 1, f"Expected one root npm ecosystem entry in dependabot.yml, got {npm_updates}"

    ignore_rules = npm_updates[0].get("ignore", [])
    recharts_ignores = [r for r in ignore_rules if r.get("dependency-name") == "recharts"]
    assert len(recharts_ignores) >= 1, f"Expected ignore rule for recharts in dependabot.yml, got {ignore_rules}"

    ignored_versions = recharts_ignores[0].get("versions", [])
    assert ">= 3.0.0" in ignored_versions, (
        f"Expected '>= 3.0.0' in recharts dependabot ignore versions, got {ignored_versions}"
    )


def test_s3_security_audit_workflow_valid_yaml_monthly_cron_and_gates():
    workflow_path = PROJECT_ROOT / ".github" / "workflows" / "security-audit.yml"
    assert workflow_path.is_file(), "Missing .github/workflows/security-audit.yml"

    raw_text = workflow_path.read_text(encoding="utf-8")
    parsed = yaml.safe_load(raw_text)
    assert isinstance(parsed, dict), "security-audit.yml did not parse to a YAML mapping"

    triggers = parsed.get("on") if "on" in parsed else parsed.get(True, {})
    assert isinstance(triggers, dict), f"Expected trigger mapping in security-audit.yml, got {triggers!r}"
    assert "workflow_dispatch" in triggers, "security-audit.yml must support workflow_dispatch"
    schedules = triggers.get("schedule", [])
    assert any(s.get("cron") == "0 6 1 * *" for s in schedules), (
        f"Expected monthly cron '0 6 1 * *' in security-audit.yml, got {schedules!r}"
    )

    assert "npm ci" in raw_text
    assert "npm audit --omit=dev --audit-level=high" in raw_text
    assert "node e2e/check_npm_audit_allowlist.mjs" in raw_text


def test_s3_verification_artifacts_and_security_md_lifecycle_table():
    deps_dir = PROJECT_ROOT / "docs" / "verification" / "deps"
    v2_txt = deps_dir / "recharts-v2-verification.txt"
    transitive_json = deps_dir / "recharts-transitive-audit.json"
    spike_md = deps_dir / "recharts-v3-spike.md"

    assert v2_txt.is_file() and v2_txt.stat().st_size > 500, "Missing or empty recharts-v2-verification.txt"
    assert transitive_json.is_file(), "Missing recharts-transitive-audit.json"
    assert spike_md.is_file() and spike_md.stat().st_size > 500, "Missing or empty recharts-v3-spike.md"

    v2_text = v2_txt.read_text(encoding="utf-8")
    assert "2026-12-03" in v2_text
    assert "npm view recharts@2.15.4 deprecated" in v2_text
    assert "npm ls react react-dom recharts" in v2_text

    audit_data = json.loads(transitive_json.read_text(encoding="utf-8"))
    assert audit_data.get("checkedDate") == "2026-12-03"
    assert audit_data.get("rootPackage", {}).get("installedVersion") == "2.15.4"
    assert audit_data.get("counts", {}).get("totalTransitiveInstances", 0) >= 35
    assert audit_data.get("counts", {}).get("rechartsSubtreeProdAdvisories") == 0

    spike_text = spike_md.read_text(encoding="utf-8")
    for expected_file in (
        "ChartsSection.jsx",
        "TopCards.jsx",
        "HydroCharts.jsx",
        "ThresholdChart.jsx",
        "HistoricalAnalysis.jsx",
        "RiverWaterLevel.jsx",
        "DistrictDrawer.jsx",
    ):
        assert expected_file in spike_text, f"Expected {expected_file} in recharts-v3-spike.md inventory"
    assert "NO-GO" in spike_text

    security_md = (PROJECT_ROOT / "docs" / "SECURITY.md").read_text(encoding="utf-8")
    assert "2027-06-03" in security_md, "docs/SECURITY.md must record review date 2027-06-03"
    assert "docs/verification/deps/recharts-v2-verification.txt" in security_md
    assert "docs/verification/deps/recharts-v3-spike.md" in security_md
    assert "Accepted Risk Allow-List" in security_md
