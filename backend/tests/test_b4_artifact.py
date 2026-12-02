"""Tests for B4: canonical model artifact schema, SHA-256 sidecar verification,
trainer overwrite guards, metadata-driven /api/model/status, and fail-closed 503."""
from __future__ import annotations

import hashlib
from pathlib import Path

from fastapi.testclient import TestClient
import joblib
import pandas as pd
import pytest

from backend.main import app
import backend.routers.predict as predict_router
from ml.api import app as ml_app
import ml.api as ml_api_mod
import ml.pipeline as pipeline_mod
import ml.train_experimental_baseline as legacy_trainer


PROJECT_ROOT = Path(__file__).resolve().parents[2]
CANONICAL_PATH = PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline.joblib"
CANONICAL_SIDECAR = PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline.joblib.sha256"


def _write_with_sidecar(path: Path, payload: dict) -> Path:
    joblib.dump(payload, path)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    sidecar = Path(f"{path}.sha256")
    sidecar.write_text(f"{digest}  {path.name}\n", encoding="utf-8")
    return sidecar


def test_canonical_artifact_schema_sidecar_and_lru_cache():
    from ml.artifact import REQUIRED_ARTIFACT_KEYS, load_artifact

    assert CANONICAL_PATH.is_file()
    assert CANONICAL_SIDECAR.is_file()

    expected_keys = {
        "pipeline",
        "features",
        "scale_columns",
        "scale_means",
        "scale_scales",
        "district_mapping",
        "risk_thresholds",
        "target",
        "status",
        "trained_on",
        "feature_sources",
        "schema_version",
        "sklearn_version",
        "model_name",
        "trained_at",
        "metrics",
    }
    assert expected_keys.issubset(set(REQUIRED_ARTIFACT_KEYS))

    a1 = load_artifact(CANONICAL_PATH)
    a2 = load_artifact(CANONICAL_PATH)
    assert a1 is a2
    assert expected_keys.issubset(set(a1.keys()))
    assert a1["status"] == "EXPERIMENTAL"

    # Normal prediction with valid artifact returns 200 and isMock == False
    client = TestClient(app)
    res = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 40.0, "forecastRainfall": 30.0},
    )
    assert res.status_code == 200
    assert res.json()["isMock"] is False


def test_corrupt_artifact_fails_before_unpickle_and_returns_503(tmp_path, monkeypatch):
    from ml.artifact import ArtifactValidationError, load_artifact

    bad_joblib = tmp_path / "corrupt.joblib"
    bad_joblib.write_bytes(b"corrupted-not-a-valid-pickle")
    Path(f"{bad_joblib}.sha256").write_text("0" * 64 + "  corrupt.joblib\n", encoding="utf-8")

    # Prove SHA-256 check happens BEFORE joblib.load (pickle deserialisation)
    called_joblib = False
    real_load = joblib.load

    def _forbid_load(*args, **kwargs):
        nonlocal called_joblib
        called_joblib = True
        return real_load(*args, **kwargs)

    monkeypatch.setattr(joblib, "load", _forbid_load)
    with pytest.raises(ArtifactValidationError):
        load_artifact(bad_joblib)
    assert called_joblib is False
    monkeypatch.setattr(joblib, "load", real_load)

    monkeypatch.delenv("ALLOW_MOCK_FALLBACK", raising=False)
    monkeypatch.setattr(predict_router, "MODEL_PATH", bad_joblib)

    client = TestClient(app)
    status_res = client.get("/api/model/status")
    assert status_res.status_code == 200
    assert status_res.json()["isAvailable"] is False
    assert status_res.json()["modelStatus"] == "Artifact Invalid"

    pred_res = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 50.0, "forecastRainfall": 40.0},
    )
    assert pred_res.status_code == 503
    pred_body = pred_res.json()
    assert pred_body["modelStatus"] == "Artifact Invalid"
    assert pred_body["isMock"] is False


def test_missing_key_or_missing_file_returns_503(tmp_path, monkeypatch):
    from ml.artifact import load_artifact

    valid_artifact = dict(load_artifact(CANONICAL_PATH))
    valid_artifact.pop("scale_means", None)

    incomplete_path = tmp_path / "missing_key.joblib"
    _write_with_sidecar(incomplete_path, valid_artifact)

    monkeypatch.delenv("ALLOW_MOCK_FALLBACK", raising=False)
    monkeypatch.setattr(predict_router, "MODEL_PATH", incomplete_path)
    client = TestClient(app)

    res_missing_key = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 30.0, "forecastRainfall": 20.0},
    )
    assert res_missing_key.status_code == 503
    assert res_missing_key.json()["modelStatus"] == "Artifact Invalid"

    # Missing file entirely (without ALLOW_MOCK_FALLBACK) -> 503 + Artifact Invalid
    monkeypatch.setattr(predict_router, "MODEL_PATH", tmp_path / "does_not_exist.joblib")
    res_missing_file = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 30.0, "forecastRainfall": 20.0},
    )
    assert res_missing_file.status_code == 503
    assert res_missing_file.json()["modelStatus"] == "Artifact Invalid"

    st = client.get("/api/model/status")
    assert st.status_code == 200
    assert st.json()["modelStatus"] == "Artifact Invalid"


def test_allow_mock_fallback_true_returns_mock_with_is_mock_true(tmp_path, monkeypatch):
    monkeypatch.setattr(predict_router, "MODEL_PATH", tmp_path / "missing_model.joblib")
    monkeypatch.setenv("ALLOW_MOCK_FALLBACK", "true")

    client = TestClient(app)
    res = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 35.0, "forecastRainfall": 25.0},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["isMock"] is True
    assert "Fallback" in body["modelStatus"]


def test_status_reflects_real_artifact_metadata_and_sklearn_mismatch(tmp_path, monkeypatch):
    from ml.artifact import load_artifact

    predict_src = Path(predict_router.__file__).read_text(encoding="utf-8")
    assert "2026-08-15" not in predict_src

    artifact_copy = dict(load_artifact(CANONICAL_PATH))
    artifact_copy["sklearn_version"] = "0.99.0-mismatch-test"
    artifact_copy["trained_at"] = "2026-11-30T12:34:56+00:00"
    artifact_copy["model_name"] = "HistGradientBoostingClassifier (CustomMetaTest)"

    mismatch_path = tmp_path / "mismatch_model.joblib"
    _write_with_sidecar(mismatch_path, artifact_copy)
    monkeypatch.setattr(predict_router, "MODEL_PATH", mismatch_path)

    client = TestClient(app)
    res = client.get("/api/model/status")
    assert res.status_code == 200
    body = res.json()
    assert body["isAvailable"] is True
    assert body["algorithm"] == "HistGradientBoostingClassifier (CustomMetaTest)"
    assert body["lastTrained"] == "2026-11-30T12:34:56+00:00"
    assert body["sklearnVersionMismatch"] is True
    assert any("sklearn" in w.lower() or "version" in w.lower() for w in body.get("warnings", []))


def test_other_trainers_and_ml_api_protected(tmp_path, monkeypatch):
    assert legacy_trainer.ARTIFACT.name != "experimental_baseline.joblib"

    days = pd.date_range("2024-05-01", periods=130, freq="D")
    raw = pd.DataFrame(
        {
            "date": days,
            "district": "barpeta",
            "rainfall_1d_mm": [20.0] * len(days),
            "flood_event_today": [1 if i % 8 == 0 else 0 for i in range(len(days))],
            "label_coverage_today": 1,
        }
    )
    prepared = pipeline_mod.add_features(raw)
    with pytest.raises(ValueError, match="experimental_baseline.joblib"):
        pipeline_mod.train(prepared, tmp_path / "experimental_baseline.joblib")

    monkeypatch.delenv("ALLOW_MOCK_FALLBACK", raising=False)
    monkeypatch.setattr(ml_api_mod, "MODEL_PATH", tmp_path / "missing_ml_api.joblib")
    ml_client = TestClient(ml_app)
    res = ml_client.post(
        "/predict",
        json={"district": "barpeta", "rainfall": 25.0, "forecastRainfall": 20.0},
    )
    assert res.status_code == 503
