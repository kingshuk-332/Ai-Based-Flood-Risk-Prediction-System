"""Tests for B13: daily district calendar reindexing, temporal leakage prevention,
validation threshold selection, probability calibration, and EXPERIMENTAL status."""
from __future__ import annotations

import json
from pathlib import Path
import warnings

from fastapi.testclient import TestClient
import joblib
import numpy as np
import pandas as pd
import pytest

from backend.main import app
import backend.routers.predict as predict_router
from ml.district import normalize_district
import ml.pipeline as pipeline_mod
from ml.pipeline import TARGET, add_features, train
import ml.train_from_preprocessed as train_prep


def test_missing_calendar_day_preserves_true_1d_and_3d_deltas():
    # 2024-06-03 is deliberately omitted so 06-02 -> 06-04 is a 2-day gap, not 1 day.
    raw = pd.DataFrame(
        {
            "date": ["2024-06-01", "2024-06-02", "2024-06-04", "2024-06-05"],
            "district": ["Dhemaji"] * 4,
            "rainfall_1d_mm": [10.0, 20.0, 40.0, 50.0],
            "water_level_m": [5.0, 6.0, 9.0, 11.0],
            "warning_level_m": [7.0, 7.0, 7.0, 7.0],
            "danger_level_m": [8.5, 8.5, 8.5, 8.5],
            "flood_event_today": [0, 0, 0, 1],
            "label_coverage_today": [1, 1, 1, 1],
        }
    )
    prepared = add_features(raw).set_index("date")

    # Complete daily calendar must include the missing date 2024-06-03
    expected_dates = list(pd.date_range("2024-06-01", "2024-06-05", freq="D"))
    assert list(prepared.index) == expected_dates

    # On 2024-06-04: 1-day prior (2024-06-03) is missing -> 1d delta & 3d rolling sum must be NaN;
    # 3-day prior (2024-06-01) WAS observed -> 3d water-level delta must be 9.0 - 5.0 == 4.0!
    row_jun04 = prepared.loc[pd.Timestamp("2024-06-04")]
    assert pd.isna(row_jun04["water_level_change_1d_m"])
    assert row_jun04["water_level_change_3d_m"] == pytest.approx(4.0)
    assert pd.isna(row_jun04["rainfall_3d_mm"])

    # On 2024-06-05: 1-day prior (2024-06-04) is observed -> 11.0 - 9.0 == 2.0;
    # 3-day prior (2024-06-02) is observed -> 11.0 - 6.0 == 5.0.
    row_jun05 = prepared.loc[pd.Timestamp("2024-06-05")]
    assert row_jun05["water_level_change_1d_m"] == pytest.approx(2.0)
    assert row_jun05["water_level_change_3d_m"] == pytest.approx(5.0)

    # On 2024-06-01: 2024-06-05 is D+4 (outside 72h window) and 2024-06-03 lacks coverage -> NaN (never 1)
    assert pd.isna(prepared.loc[pd.Timestamp("2024-06-01"), TARGET])


def test_utc_timestamp_and_karbi_anglong_disambiguation(tmp_path):
    pipeline_src = Path(pipeline_mod.__file__).read_text(encoding="utf-8")
    assert "utcnow" not in pipeline_src

    assert normalize_district("karbi-anglong-east") == "karbi anglong east"
    assert normalize_district("karbi-anglong-west") == "karbi anglong west"
    assert normalize_district("karbi-anglong-east") != normalize_district("karbi-anglong-west")

    days = pd.date_range("2024-05-01", periods=130, freq="D")
    rng = np.random.default_rng(42)
    raw = pd.DataFrame(
        {
            "date": days,
            "district": "barpeta",
            "rainfall_1d_mm": rng.uniform(0.0, 120.0, size=len(days)),
            "water_level_m": rng.uniform(4.0, 9.0, size=len(days)),
            "warning_level_m": 7.0,
            "danger_level_m": 8.0,
            "flood_event_today": [1 if i % 9 == 0 else 0 for i in range(len(days))],
            "label_coverage_today": 1,
        }
    )
    prepared = add_features(raw)
    out_model = tmp_path / "pipeline_test_model.joblib"
    train(prepared, out_model)
    saved = joblib.load(out_model)
    ts = pd.Timestamp(saved["trained_at"])
    assert ts.tzinfo is not None


def test_no_future_leakage_in_features_or_72h_labels():
    days = pd.date_range("2024-06-01", periods=40, freq="D")
    rng = np.random.default_rng(7)
    base = pd.DataFrame(
        {
            "date": days,
            "district": "majuli",
            "rainfall_1d_mm": rng.uniform(1.0, 80.0, size=len(days)),
            "water_level_m": rng.uniform(5.0, 10.0, size=len(days)),
            "warning_level_m": 7.5,
            "danger_level_m": 8.5,
            "flood_event_today": 0,
            "label_coverage_today": 1,
        }
    )
    cutoff_date = days[20]
    feat_orig = add_features(base, make_label=False)

    # Perturb and shuffle all future rows strictly after cutoff_date
    perturbed = base.copy()
    future_mask = perturbed["date"] > cutoff_date
    perturbed.loc[future_mask, "rainfall_1d_mm"] = rng.permutation(
        perturbed.loc[future_mask, "rainfall_1d_mm"].to_numpy() * 50.0 + 999.0
    )
    perturbed.loc[future_mask, "water_level_m"] = rng.permutation(
        perturbed.loc[future_mask, "water_level_m"].to_numpy() * 10.0 + 100.0
    )
    feat_perturbed = add_features(perturbed, make_label=False)

    pd.testing.assert_frame_equal(
        feat_orig[feat_orig["date"] <= cutoff_date].reset_index(drop=True),
        feat_perturbed[feat_perturbed["date"] <= cutoff_date].reset_index(drop=True),
    )

    # Label leakage check: flood ONLY on D (index 10) or ONLY on D+4 (index 14) must give 0 on D
    only_d_and_d4 = base.copy()
    only_d_and_d4.loc[only_d_and_d4["date"].isin([days[10], days[14]]), "flood_event_today"] = 1
    labelled_outside = add_features(only_d_and_d4, make_label=True).set_index("date")
    assert labelled_outside.loc[days[10], TARGET] == 0

    # Flood on D+1, D+2, or D+3 must each give 1 on D
    for offset in (1, 2, 3):
        inside = base.copy()
        inside.loc[inside["date"] == days[10 + offset], "flood_event_today"] = 1
        labelled_inside = add_features(inside, make_label=True).set_index("date")
        assert labelled_inside.loc[days[10], TARGET] == 1


def test_train_from_preprocessed_calibration_metrics_and_experimental_status(tmp_path, monkeypatch):
    tmp_artifact = tmp_path / "experimental_baseline.joblib"
    tmp_metrics = tmp_path / "experimental_baseline_metrics.json"
    monkeypatch.setattr(train_prep, "ARTIFACT", tmp_artifact)
    monkeypatch.setattr(train_prep, "METRICS", tmp_metrics)

    with warnings.catch_warnings():
        warnings.simplefilter("error", DeprecationWarning)
        warnings.simplefilter("error", FutureWarning)
        train_prep.main()

    artifact = joblib.load(tmp_artifact)
    metrics = json.loads(tmp_metrics.read_text(encoding="utf-8"))

    assert artifact["status"] == "EXPERIMENTAL"
    assert "Verified" not in artifact["status"]
    assert "EXPERIMENTAL" in metrics["status"]

    for split_name in ("validation", "test"):
        split_metrics = metrics[split_name]
        for required_metric in (
            "pr_auc",
            "roc_auc",
            "brier_score",
            "recall_at_fixed_precision",
            "operating_threshold",
            "precision",
            "recall",
            "f1",
            "f1_at_0_5",
        ):
            assert required_metric in split_metrics, f"Missing {required_metric} in {split_name}"

    # Calibrated validation Brier score on ~5.5% base-rate split must be well-calibrated (< 0.055)
    assert metrics["validation"]["brier_score"] < 0.055
    assert metrics["test"]["brier_score"] < 0.025
    assert metrics["validation"]["operating_threshold"] == metrics["test"]["operating_threshold"]

    # /api/model/status must NOT report "Verified" while precision at operating threshold is low
    monkeypatch.setattr(predict_router, "MODEL_PATH", tmp_artifact)
    monkeypatch.setattr(predict_router, "METRICS_PATH", tmp_metrics)
    client = TestClient(app)
    res = client.get("/api/model/status")
    assert res.status_code == 200
    status_body = res.json()
    assert "Verified" not in status_body["modelStatus"]
    assert "EXPERIMENTAL" in status_body["modelStatus"].upper()
