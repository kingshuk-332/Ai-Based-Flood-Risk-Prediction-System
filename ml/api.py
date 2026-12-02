"""Standalone FastAPI ML microservice (read-only consumer of validated artifacts).

WARNING: This service never trains or overwrites ``experimental_baseline.joblib``.
It loads artifacts strictly through ``ml.artifact.load_artifact`` (verifying the
``.sha256`` sidecar and canonical schema before unpickling) and fails closed with
HTTP 503 unless ``ALLOW_MOCK_FALLBACK=true`` is explicitly enabled.
"""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import numpy as np
import pandas as pd
from pydantic import BaseModel, Field, field_validator

from ml.artifact import ArtifactValidationError, load_artifact
from ml.district import canonical_district_to_code, normalize_district


MODEL_PATH = Path(os.getenv("FLOOD_MODEL_PATH", "ml/artifacts/flood_model.joblib"))
app = FastAPI(title="FloodPred ML API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()],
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


def _allow_mock_fallback() -> bool:
    return os.getenv("ALLOW_MOCK_FALLBACK", "").strip().lower() in ("1", "true", "yes")


def category(probability: float, thresholds: dict[str, float] | None = None) -> str:
    cuts = thresholds or {"moderate": 0.25, "high": 0.50, "extreme": 0.75}
    if probability < cuts["moderate"]:
        return "safe"
    if probability < cuts["high"]:
        return "moderate"
    if probability < cuts["extreme"]:
        return "high"
    return "extreme"


def mock_probability(item: PredictionInput) -> float:
    score = (
        0.004 * item.rainfall
        + 0.005 * item.forecastRainfall
        + 0.003 * (item.soilMoisture or 0)
        + 0.002 * (item.humidity or 0)
    )
    return float(np.clip(score, 0.02, 0.95))


@app.get("/health")
def health():
    try:
        artifact = load_artifact(MODEL_PATH)
        return {
            "status": "ok",
            "modelStatus": artifact.get("status", "EXPERIMENTAL"),
            "modelPath": MODEL_PATH.name,
        }
    except ArtifactValidationError as exc:
        return {
            "status": "degraded",
            "modelStatus": "Artifact Invalid",
            "detail": str(exc),
            "modelPath": MODEL_PATH.name,
        }


@app.post("/predict")
def predict(item: PredictionInput):
    recommendations = {
        "safe": "Continue routine monitoring.",
        "moderate": "Monitor river and rainfall updates closely.",
        "high": "Prepare response resources and notify at-risk communities.",
        "extreme": "Activate emergency response and follow official evacuation guidance.",
    }
    try:
        artifact = load_artifact(MODEL_PATH)
        now = pd.Timestamp.now("UTC")
        canonical_dist = normalize_district(item.district)
        dist_code = canonical_district_to_code()[canonical_dist]
        values = {
            "district": canonical_dist,
            "district_encoded": dist_code,
            "rainfall_1d_mm": item.rainfall,
            "rainfall_mm": item.rainfall,
            "rainfall_lag_1d": item.rainfall,
            "rainfall_3d_mm": item.rainfall,
            "rainfall_7d_mm": item.rainfall,
            "rainfall_14d_mm": item.rainfall,
            "rainfall_30d_mm": item.rainfall,
            "rainfall_3d_max_mm": item.rainfall,
            "water_level_m": item.riverLevel,
            "river_discharge_m3s": item.riverLevel,
            "month": now.month,
            "day_of_year": now.dayofyear,
            "monsoon_season_flag": int(now.month in [5, 6, 7, 8, 9, 10]),
            "monsoon_phase": 0 if now.month in (5, 6) else (1 if now.month in (7, 8) else 2),
        }
        frame = pd.DataFrame([{feature: values.get(feature, np.nan) for feature in artifact["features"]}])
        scale_cols = artifact.get("scale_columns", [])
        if scale_cols:
            means = np.asarray(artifact["scale_means"])
            scales = np.asarray(artifact["scale_scales"])
            frame[scale_cols] = (frame[scale_cols].to_numpy() - means) / scales
        probability = float(artifact["pipeline"].predict_proba(frame[artifact["features"]])[:, 1][0])
        status = str(artifact.get("status", "EXPERIMENTAL"))
        thresholds = artifact.get("risk_thresholds")
        is_mock = False
    except ArtifactValidationError as exc:
        if not _allow_mock_fallback():
            return JSONResponse(
                status_code=503,
                content={
                    "detail": str(exc),
                    "modelStatus": "Artifact Invalid",
                    "isMock": False,
                },
            )
        probability = mock_probability(item)
        status = "Fallback Mode (Artifact Invalid)"
        thresholds = None
        is_mock = True

    risk = category(probability, thresholds)
    return {
        "floodProbability": round(probability * 100, 1),
        "riskCategory": risk,
        "confidence": None,
        "recommendation": recommendations[risk],
        "modelStatus": status,
        "isMock": is_mock,
    }
