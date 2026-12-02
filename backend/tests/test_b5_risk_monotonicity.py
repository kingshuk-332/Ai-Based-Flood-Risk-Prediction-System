"""Tests for B5: honest monotonic flood risk scoring, single-source thresholds,
real month/off-season warning, explicit lag/rolling approximation metadata,
riverDischargeM3s (+ deprecated riverLevel alias), and blend factor exposure."""
from __future__ import annotations

from fastapi.testclient import TestClient
import pandas as pd
import pytest

from backend.main import app
import backend.routers.predict as predict_router


def test_single_source_risk_thresholds_and_dead_helper_removed():
    # Dead duplicate helper must be removed so only one categoriser exists
    has_cat = hasattr(predict_router, "_category")
    has_score_cat = hasattr(predict_router, "_score_to_category")
    assert has_cat != has_score_cat, "Exactly one risk categorisation function must exist"

    client = TestClient(app)
    scenarios = [
        {"district": "barpeta", "rainfall": 2.0, "forecastRainfall": 2.0, "riverDischargeM3s": 250.0, "soilMoisture": 22.0},
        {"district": "barpeta", "rainfall": 45.0, "forecastRainfall": 40.0, "riverDischargeM3s": 6500.0, "soilMoisture": 40.0},
        {"district": "barpeta", "rainfall": 115.0, "forecastRainfall": 95.0, "riverDischargeM3s": 14500.0, "soilMoisture": 45.0},
        {"district": "barpeta", "rainfall": 290.0, "forecastRainfall": 250.0, "riverDischargeM3s": 38000.0, "soilMoisture": 55.0},
    ]
    for payload in scenarios:
        res = client.post("/api/predict", json=payload)
        assert res.status_code == 200
        body = res.json()
        cuts = body["riskThresholds"]
        prob = body["floodProbability"]
        expected = (
            "safe"
            if prob < cuts["moderate"]
            else "moderate"
            if prob < cuts["high"]
            else "high"
            if prob < cuts["extreme"]
            else "extreme"
        )
        assert body["riskCategory"] == expected, (
            f"Category {body['riskCategory']} disagrees with floodProbability={prob} and cuts={cuts}"
        )


def test_real_month_used_and_off_season_warning(monkeypatch):
    client = TestClient(app)

    # January (month=1, outside May-Oct) -> real month=1, warnings=["off-season input"]
    monkeypatch.setattr(predict_router, "_current_timestamp", lambda: pd.Timestamp("2026-01-15T10:00:00Z"))
    res_jan = client.post(
        "/api/predict",
        json={"district": "kamrup-metro", "rainfall": 15.0, "forecastRainfall": 10.0, "riverDischargeM3s": 1200.0},
    )
    assert res_jan.status_code == 200
    assert res_jan.json()["warnings"] == ["off-season input"]

    # July (month=7, peak monsoon) -> warnings == []
    monkeypatch.setattr(predict_router, "_current_timestamp", lambda: pd.Timestamp("2026-07-15T10:00:00Z"))
    res_jul = client.post(
        "/api/predict",
        json={"district": "kamrup-metro", "rainfall": 15.0, "forecastRainfall": 10.0, "riverDischargeM3s": 1200.0},
    )
    assert res_jul.status_code == 200
    assert res_jul.json()["warnings"] == []


def test_optional_history_fields_input_quality_and_approximated_features():
    client = TestClient(app)

    # Without history fields -> inputQuality == "approximated" and approximatedFeatures non-empty
    partial_res = client.post(
        "/api/predict",
        json={
            "district": "dhemaji",
            "rainfall": 80.0,
            "forecastRainfall": 60.0,
            "riverDischargeM3s": 9000.0,
        },
    )
    assert partial_res.status_code == 200
    partial_body = partial_res.json()
    assert partial_body["inputQuality"] == "approximated"
    approx = partial_body["approximatedFeatures"]
    assert isinstance(approx, list) and len(approx) > 0
    assert "rainfall_lag_1d" in approx
    assert "rainfall_rolling_7d" in approx
    assert "river_discharge_m3s_lag_1d" in approx

    # With all history fields provided -> inputQuality == "complete", approximatedFeatures == []
    complete_res = client.post(
        "/api/predict",
        json={
            "district": "dhemaji",
            "rainfall": 80.0,
            "forecastRainfall": 60.0,
            "riverDischargeM3s": 9000.0,
            "temperature": 28.5,
            "humidity": 88.0,
            "soilMoisture": 48.0,
            "rainfallLag1d": 70.0,
            "rainfallLag2d": 55.0,
            "rainfall3d": 205.0,
            "rainfall7d": 340.0,
            "rainfall14d": 510.0,
            "riverDischargeLag1d": 8500.0,
            "riverDischarge3d": 8200.0,
        },
    )
    assert complete_res.status_code == 200
    complete_body = complete_res.json()
    assert complete_body["inputQuality"] == "complete"
    assert complete_body["approximatedFeatures"] == []


def test_river_discharge_m3s_and_deprecated_river_level_alias_plus_blend_factors():
    client = TestClient(app)

    res_new = client.post(
        "/api/predict",
        json={
            "district": "majuli",
            "rainfall": 110.0,
            "forecastRainfall": 90.0,
            "riverDischargeM3s": 18000.0,
            "temperature": 28.0,
            "humidity": 86.0,
            "soilMoisture": 46.0,
        },
    )
    res_legacy = client.post(
        "/api/predict",
        json={
            "district": "majuli",
            "rainfall": 110.0,
            "forecastRainfall": 90.0,
            "riverLevel": 18000.0,
            "temperature": 28.0,
            "humidity": 86.0,
            "soilMoisture": 46.0,
        },
    )
    assert res_new.status_code == 200
    assert res_legacy.status_code == 200
    b_new = res_new.json()
    b_leg = res_legacy.json()
    assert b_new["floodProbability"] == b_leg["floodProbability"]
    assert b_new["rawModelProbability"] == b_leg["rawModelProbability"]

    # Blend factors exposed and follow 0.45 * mlFactor + 0.55 * physicalFactor
    assert b_new["rawModelProbability"] is not None
    assert b_new["physicalFactor"] is not None
    assert b_new["mlFactor"] is not None
    assert 0.0 <= b_new["physicalFactor"] <= 1.0
    assert 0.0 <= b_new["mlFactor"] <= 1.0
    expected_score = (0.45 * b_new["mlFactor"] + 0.55 * b_new["physicalFactor"]) * 100.0
    assert b_new["calibratedScore"] == pytest.approx(expected_score, abs=0.2)


def test_monotonicity_in_rainfall_and_river_discharge_and_extremes():
    client = TestClient(app)

    # 1. Higher rainfall never reduces floodProbability / calibratedScore
    rain_grid = [0.0, 5.0, 15.0, 35.0, 65.0, 100.0, 150.0, 220.0, 320.0]
    rain_scores = []
    for r in rain_grid:
        res = client.post(
            "/api/predict",
            json={
                "district": "barpeta",
                "rainfall": r,
                "forecastRainfall": 20.0,
                "riverDischargeM3s": 5000.0,
                "temperature": 28.0,
                "humidity": 82.0,
                "soilMoisture": 40.0,
            },
        )
        assert res.status_code == 200
        rain_scores.append(res.json()["calibratedScore"])

    for prev, curr in zip(rain_scores, rain_scores[1:]):
        assert curr >= prev, f"Rainfall monotonicity violated: {rain_scores}"
    assert rain_scores[-1] > rain_scores[0]

    # 2. Higher riverDischargeM3s never reduces floodProbability / calibratedScore
    river_grid = [100.0, 500.0, 2000.0, 6000.0, 12000.0, 20000.0, 30000.0, 42000.0]
    river_scores = []
    for q in river_grid:
        res = client.post(
            "/api/predict",
            json={
                "district": "barpeta",
                "rainfall": 50.0,
                "forecastRainfall": 45.0,
                "riverDischargeM3s": q,
                "temperature": 28.0,
                "humidity": 82.0,
                "soilMoisture": 40.0,
            },
        )
        assert res.status_code == 200
        river_scores.append(res.json()["calibratedScore"])

    for prev, curr in zip(river_scores, river_scores[1:]):
        assert curr >= prev, f"River discharge monotonicity violated: {river_scores}"
    assert river_scores[-1] > river_scores[0]

    # 3. Dry baseline -> "safe"; extreme flood -> "extreme"
    dry_res = client.post(
        "/api/predict",
        json={
            "district": "barpeta",
            "rainfall": 2.0,
            "forecastRainfall": 1.0,
            "riverDischargeM3s": 250.0,
            "temperature": 28.0,
            "humidity": 60.0,
            "soilMoisture": 22.0,
        },
    )
    assert dry_res.status_code == 200
    assert dry_res.json()["riskCategory"] == "safe"

    ext_res = client.post(
        "/api/predict",
        json={
            "district": "barpeta",
            "rainfall": 300.0,
            "forecastRainfall": 260.0,
            "riverDischargeM3s": 38000.0,
            "temperature": 27.0,
            "humidity": 95.0,
            "soilMoisture": 55.0,
        },
    )
    assert ext_res.status_code == 200
    assert ext_res.json()["riskCategory"] == "extreme"
