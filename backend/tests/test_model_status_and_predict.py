from fastapi.testclient import TestClient
from backend.main import app


client = TestClient(app)

def test_model_status_endpoint():
    response = client.get("/api/model/status")
    assert response.status_code == 200
    data = response.json()
    assert "algorithm" in data
    assert "HistGradientBoostingClassifier" in data["algorithm"]
    assert "modelVersion" in data
    assert data["riskThresholds"] == {"moderate": 0.03, "high": 0.1, "extreme": 0.25}
    if data["isAvailable"]:
        assert data["validationMetrics"] is not None
        assert "f1_at_0_5" in data["validationMetrics"]
        # Real validation F1 is ~0.257, not 0.942
        assert data["validationMetrics"]["f1_at_0_5"] < 0.5

def test_predict_endpoint_returns_raw_and_calibrated():
    payload = {
        "district": "kamrup-metro",
        "rainfall": 120.0,
        "forecastRainfall": 90.0,
        "riverLevel": 15000.0,
        "temperature": 28.0,
        "humidity": 85.0,
        "soilMoisture": 45.0,
    }
    response = client.post("/api/predict", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "floodProbability" in data
    assert "riskCategory" in data
    assert data["riskCategory"] in ["safe", "moderate", "high", "extreme"]
    assert "recommendation" in data
    assert "protocolDirective" in data
    assert len(data["protocolDirective"]) > 0
    # Check riskThresholds matches single source of truth (0.03, 0.10, 0.25 in percentage: 3, 10, 25)
    assert data["riskThresholds"] == {"moderate": 3.0, "high": 10.0, "extreme": 25.0}


def test_predict_endpoint_extreme_flood_scenario():
    payload = {
        "district": "barpeta",
        "rainfall": 300.0,
        "forecastRainfall": 250.0,
        "riverLevel": 38000.0,
        "temperature": 27.0,
        "humidity": 95.0,
        "soilMoisture": 55.0,
    }
    response = client.post("/api/predict", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["floodProbability"] >= 75.0
    assert data["riskCategory"] == "extreme"
    assert "Evacuation" in data["protocolDirective"]


def test_predict_endpoint_safe_dry_scenario():
    payload = {
        "district": "barpeta",
        "rainfall": 5.0,
        "forecastRainfall": 5.0,
        "riverLevel": 300.0,
        "temperature": 28.0,
        "humidity": 60.0,
        "soilMoisture": 25.0,
    }
    response = client.post("/api/predict", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["floodProbability"] < 25.0
    assert data["riskCategory"] == "safe"
    assert "Standard surveillance" in data["protocolDirective"]


def test_predict_mock_fallback_on_missing_model(monkeypatch):
    from pathlib import Path
    import backend.routers.predict as predict_router
    # Point model path to non-existent file and opt into explicit mock fallback
    monkeypatch.setattr(predict_router, "MODEL_PATH", Path("non_existent_model.joblib"))
    monkeypatch.setenv("ALLOW_MOCK_FALLBACK", "true")
    payload = {
        "district": "barpeta",
        "rainfall": 20.0,
        "forecastRainfall": 10.0,
    }
    response = client.post("/api/predict", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["modelStatus"] == "Fallback Mode (No Model Found)"
    assert data["isMock"] is True
    assert data["protocolDirective"] is not None
