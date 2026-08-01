"""ML prediction endpoint — delegates to the existing ml/ pipeline."""
from __future__ import annotations


from pathlib import Path

import numpy as np
from fastapi import APIRouter

from backend.config import get_settings
from backend.schemas.predict import PredictionRequest, PredictionResponse

router = APIRouter(tags=["Prediction"])

settings = get_settings()
MODEL_PATH = Path(settings.FLOOD_MODEL_PATH)

RECOMMENDATIONS = {
    "safe": "Continue routine monitoring.",
    "moderate": "Monitor river and rainfall updates closely.",
    "high": "Prepare response resources and notify at-risk communities.",
    "extreme": "Activate emergency response and follow official evacuation guidance.",
}


def _category(probability: float) -> str:
    if probability < 0.25:
        return "safe"
    if probability < 0.50:
        return "moderate"
    if probability < 0.75:
        return "high"
    return "extreme"


def _mock_probability(item: PredictionRequest) -> float:
    """Demo-only fallback — not a trained model."""
    score = (
        0.004 * item.rainfall
        + 0.005 * item.forecastRainfall
        + 0.003 * (item.soilMoisture or 0)
        + 0.002 * (item.humidity or 0)
    )
    return float(np.clip(score, 0.02, 0.95))


@router.post("/predict", response_model=PredictionResponse)
async def predict(item: PredictionRequest):
    """Return flood risk prediction. Uses the trained model if available, else a mock."""
    if MODEL_PATH.exists():
        try:
            import pandas as pd
            from ml.pipeline import load_model

            artifact = load_model(MODEL_PATH)
            now = pd.Timestamp.now()
            values = {
                "district": item.district.lower().strip(),
                "rainfall_1d_mm": item.rainfall,
                "rainfall_mm": item.rainfall,
                "rainfall_3d_mm": item.rainfall,
                "rainfall_7d_mm": item.rainfall,
                "rainfall_14d_mm": item.rainfall,
                "rainfall_30d_mm": item.rainfall,
                "rainfall_3d_max_mm": item.rainfall,
                "water_level_m": item.riverLevel,
                "month": now.month,
                "day_of_year": now.dayofyear,
                "monsoon_season_flag": int(now.month in [5, 6, 7, 8, 9, 10]),
            }
            frame = pd.DataFrame(
                [{feature: values.get(feature, np.nan) for feature in artifact["features"]}]
            )
            probability = float(
                artifact["pipeline"].predict_proba(frame[artifact["features"]])[:, 1][0]
            )
            model_status = artifact.get("status", "trained")
        except Exception:
            probability = _mock_probability(item)
            model_status = "mock_untrained"
    else:
        probability = _mock_probability(item)
        model_status = "mock_untrained"

    risk = _category(probability)
    return PredictionResponse(
        floodProbability=round(probability * 100, 1),
        riskCategory=risk,
        confidence=75 if model_status == "trained" else None,
        recommendation=RECOMMENDATIONS[risk],
        modelStatus=model_status,
    )
