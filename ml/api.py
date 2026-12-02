"""FastAPI prediction service. Uses a clearly labelled deterministic mock until trained model exists."""
from __future__ import annotations
import os
from pathlib import Path
import numpy as np
import pandas as pd
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from ml.district import normalize_district
from ml.pipeline import load_model

MODEL_PATH = Path(os.getenv("FLOOD_MODEL_PATH", "ml/artifacts/flood_model.joblib"))
app = FastAPI(title="FloodGuard Assam ML API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(","),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

class PredictionInput(BaseModel):
    district: str
    rainfall: float = Field(ge=0, description="Current daily rainfall in mm")
    riverLevel: float | None = Field(default=None, ge=0)
    humidity: float | None = Field(default=None, ge=0, le=100)
    temperature: float | None = None
    soilMoisture: float | None = Field(default=None, ge=0, le=100)
    forecastRainfall: float = Field(ge=0, description="Forecast next 24h rainfall in mm")

    @field_validator("district")
    @classmethod
    def _validate_district(cls, value: str) -> str:
        return normalize_district(value)

def category(probability: float) -> str:
    if probability < .25: return "safe"
    if probability < .50: return "moderate"
    if probability < .75: return "high"
    return "extreme"

def mock_probability(item: PredictionInput) -> float:
    # Demo-only fallback. It is not a trained model and is deliberately exposed as such.
    score = 0.004 * item.rainfall + 0.005 * item.forecastRainfall + 0.003 * (item.soilMoisture or 0) + 0.002 * (item.humidity or 0)
    return float(np.clip(score, 0.02, 0.95))

@app.get("/health")
def health():
    model_status = "mock_untrained"
    if MODEL_PATH.exists():
        model_status = load_model(MODEL_PATH).get("status", "trained")
    return {"status": "ok", "modelStatus": model_status, "modelPath": str(MODEL_PATH)}

@app.post("/predict")
def predict(item: PredictionInput):
    if MODEL_PATH.exists():
        artifact = load_model(MODEL_PATH)
        now = pd.Timestamp.now()
        values = {"district": normalize_district(item.district), "rainfall_1d_mm": item.rainfall,
                  "rainfall_mm": item.rainfall,
                  "rainfall_3d_mm": item.rainfall, "rainfall_7d_mm": item.rainfall,
                  "rainfall_14d_mm": item.rainfall, "rainfall_30d_mm": item.rainfall,
                  "rainfall_3d_max_mm": item.rainfall, "water_level_m": item.riverLevel,
                  "month": now.month, "day_of_year": now.dayofyear,
                  "monsoon_season_flag": int(now.month in [5, 6, 7, 8, 9, 10])}
        # The live form lacks historical lags and basin metadata. Retain them as missing so
        # the trained pipeline applies its fitted imputation rather than inventing readings.
        frame = pd.DataFrame([{feature: values.get(feature, np.nan) for feature in artifact["features"]}])
        probability = float(artifact["pipeline"].predict_proba(frame[artifact["features"]])[:, 1][0])
        status = artifact.get("status", "trained")
    else:
        probability, status = mock_probability(item), "mock_untrained"
    risk = category(probability)
    recommendations = {"safe": "Continue routine monitoring.", "moderate": "Monitor river and rainfall updates closely.", "high": "Prepare response resources and notify at-risk communities.", "extreme": "Activate emergency response and follow official evacuation guidance."}
    return {"floodProbability": round(probability * 100, 1), "riskCategory": risk, "confidence": 75 if status == "trained" else None, "recommendation": recommendations[risk], "modelStatus": status}
