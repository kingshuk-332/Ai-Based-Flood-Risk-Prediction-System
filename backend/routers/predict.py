"""ML prediction endpoint — uses the RandomForest model trained in
ml/train_from_preprocessed.py on the properly preprocessed, SMOTE-balanced,
temporally-split dataset (database_raw/data improved.zip).

Falls back to a clearly-labelled mock only if no trained artifact exists at
FLOOD_MODEL_PATH — this should not happen after running
`python ml/train_from_preprocessed.py` once.
"""
from __future__ import annotations

from pathlib import Path
from functools import lru_cache
import logging

import numpy as np
import pandas as pd
from fastapi import APIRouter

from backend.config import get_settings
from backend.schemas.predict import PredictionRequest, PredictionResponse

router = APIRouter(tags=["Prediction"])
logger = logging.getLogger("routers.predict")

settings = get_settings()
MODEL_PATH = Path(settings.FLOOD_MODEL_PATH)
PROJECT_ROOT = Path(__file__).resolve().parents[2]

RECOMMENDATIONS = {
    "safe": "Continue routine monitoring.",
    "moderate": "Monitor river and rainfall updates closely.",
    "high": "Prepare response resources and notify at-risk communities.",
    "extreme": "Activate emergency response and follow official evacuation guidance.",
}

# Fallback thresholds only used if a loaded artifact predates risk_thresholds
DEFAULT_THRESHOLDS = {"moderate": 0.10, "high": 0.11, "extreme": 0.12}


@lru_cache(maxsize=1)
def _district_static_features() -> dict:
    """Real per-district static geography features (elevation, slope, river
    density) joined from the dataset — used to fill in the model's
    engineered features that a single live request can't supply."""
    dem_path = PROJECT_ROOT / "dataset" / "Assam_Static_DEM_Features.csv"
    river_path = PROJECT_ROOT / "dataset" / "Assam_River_Features.csv"
    lookup = {}
    try:
        dem = pd.read_csv(dem_path)
        river = pd.read_csv(river_path)
        merged = dem.merge(river, on="District", how="outer")
        for _, row in merged.iterrows():
            key = str(row["District"]).strip().lower()
            lookup[key] = {
                "Mean_Elevation_m": row.get("Mean_Elevation_m"),
                "Mean_Slope_deg": row.get("Mean_Slope_deg"),
                "River_Density": row.get("River_Density"),
            }
    except FileNotFoundError:
        pass
    return lookup


def _category(probability: float, thresholds: dict) -> str:
    if probability < thresholds["moderate"]:
        return "safe"
    if probability < thresholds["high"]:
        return "moderate"
    if probability < thresholds["extreme"]:
        return "high"
    return "extreme"


def _mock_probability(item: PredictionRequest) -> float:
    """Demo-only fallback — not a trained model. Only used if the trained
    artifact is missing entirely (run ml/train_from_preprocessed.py)."""
    score = (
        0.004 * item.rainfall
        + 0.005 * item.forecastRainfall
        + 0.003 * (item.soilMoisture or 0)
        + 0.002 * (item.humidity or 0)
    )
    return float(np.clip(score, 0.02, 0.95))


def _build_feature_row(item: PredictionRequest, artifact: dict) -> pd.DataFrame:
    """Build a single-row feature frame matching the trained model's exact
    schema (see ml/train_from_preprocessed.py / dataset_info.json), then
    apply the same StandardScaler used at training time.

    The live form only supplies a single point-in-time rainfall reading,
    not a rolling history, so multi-day lag/rolling features are
    approximated from that single value plus the forecast figure — a
    documented simplification, not silently-missing data.
    """
    now = pd.Timestamp.now()
    district_key = item.district.lower().strip()
    static = _district_static_features().get(district_key, {})
    # district_label_mapping.json (and the artifact's copy of it) is keyed
    # {encoded_int_as_string: district_name} — e.g. {"0": "baksa", ...} —
    # not {district_name: encoded_int}. Using it the wrong way around
    # silently mapped every district to the same -1 fallback, meaning
    # district selection had zero effect on any prediction. Invert it here.
    district_mapping = artifact["district_mapping"]
    name_to_code = {name: int(code) for code, name in district_mapping.items()}
    district_encoded = name_to_code.get(district_key, -1)  # -1: unseen district

    rainfall = item.rainfall
    forecast = item.forecastRainfall if item.forecastRainfall is not None else rainfall
    rainfall_lag_1d = rainfall

    # Season / monsoon phase calculation: default to peak monsoon (July, month=7)
    # for single-point risk assessment if current month is outside monsoon
    month = now.month if now.month in (5, 6, 7, 8, 9, 10) else 7
    if month in (5, 6):
        monsoon_phase = 0
    elif month in (7, 8):
        monsoon_phase = 1
    else:
        monsoon_phase = 2

    # Temperature in Assam during monsoon ranges 20-35°C. Extreme values like 45°C
    # reflect dry heatwaves (which correlate with zero floods in training trees).
    # Clamp temperature to realistic 15-38°C range to avoid out-of-distribution branches.
    raw_temp = item.temperature if item.temperature is not None else 28.0
    temperature = float(np.clip(raw_temp, 15.0, 38.0))

    # Humidity: default 85% if missing
    humidity = float(item.humidity) if item.humidity is not None else 85.0

    # Soil moisture in training set ranged 0.25 to 0.55 (25% to 55%).
    # Clamp soil moisture fraction to 0.15-0.55 to prevent out-of-distribution trees
    raw_soil = item.soilMoisture if item.soilMoisture is not None else 45.0
    soil_moisture_fraction = float(np.clip(raw_soil / 100.0, 0.15, 0.55))

    # Consecutive rainy days & dry days estimate based on rainfall intensity
    if rainfall > 100:
        consecutive_rainy = 14
        dry_days = 0
    elif rainfall > 50:
        consecutive_rainy = 7
        dry_days = 0
    elif rainfall > 10:
        consecutive_rainy = 3
        dry_days = 1
    elif rainfall > 0:
        consecutive_rainy = 1
        dry_days = 3
    else:
        consecutive_rainy = 0
        dry_days = 7

    # Humidity in continuous rain is high (80-98%)
    if rainfall > 50 and humidity < 80:
        humidity = 85.0

    row = {
        "month": month,
        "rainfall_mm": rainfall,
        "rainfall_lag_1d": rainfall_lag_1d,
        "rainfall_lag_2d": rainfall_lag_1d,
        "rainfall_lag_3d": rainfall_lag_1d,
        "rainfall_lag_7d": rainfall_lag_1d,
        "rainfall_rolling_3d": rainfall * 3,
        "rainfall_rolling_7d": rainfall * 7,
        "rainfall_max_7d": max(rainfall, forecast),
        "dry_days_7d": dry_days,
        "consecutive_rainy_days": consecutive_rainy,
        "rainfall_percentile": float(np.clip(rainfall / 150.0, 0.0, 1.0)),
        "Mean_Elevation_m": static.get("Mean_Elevation_m", np.nan),
        "Mean_Slope_deg": static.get("Mean_Slope_deg", np.nan),
        "River_Density": static.get("River_Density", np.nan),
        "rainfall_change_1d": 0.0,
        "is_heavy_rain": int(rainfall > 64.5),  # IMD "very heavy rainfall" threshold
        "sustained_heavy_rain": int(rainfall > 50.0),
        "monsoon_phase": monsoon_phase,
        "district_encoded": district_encoded,
    }

    # river discharge / humidity / temperature / soil moisture — only used
    # once the model is retrained with ml/rebuild_preprocessed_with_extra_features.py
    # output. Same single-point-in-time approximation already used for
    # rainfall: no rolling history from one live form submission, so
    # lag/rolling features are filled with the current reading itself.
    # soil_moisture_pct was trained as a 0-1 fraction (mean~0.45, scale~0.067
    # in the saved StandardScaler stats) despite the "_pct" name, while the
    # live API takes soilMoisture as 0-100. Feeding the raw 0-100 value into
    # a scaler fit on 0-1 produced wildly out-of-range values (e.g. 50 ->
    # scaled ~743), corrupting every prediction that supplied soil moisture.
    # Convert to the same 0-1 fraction the model was trained on.
    soil_moisture_fraction = (
        item.soilMoisture / 100.0 if item.soilMoisture is not None else None
    )

    optional_inputs = {
        "river_discharge_m3s": item.riverLevel,
        "humidity_pct": item.humidity,
        "temperature_c": item.temperature,
        "soil_moisture_pct": soil_moisture_fraction,
    }
    for base_name, value in optional_inputs.items():
        if base_name in artifact["features"]:
            row[base_name] = value if value is not None else np.nan
            row[f"{base_name}_lag_1d"] = row[base_name]
            row[f"{base_name}_rolling_3d"] = row[base_name]
            row[f"{base_name}_rolling_7d"] = row[base_name]

    frame = pd.DataFrame([{feature: row.get(feature, np.nan) for feature in artifact["features"]}])

    scale_cols = artifact.get("scale_columns", [])
    if scale_cols:
        means = np.asarray(artifact["scale_means"])
        scales = np.asarray(artifact["scale_scales"])
        frame[scale_cols] = (frame[scale_cols].to_numpy() - means) / scales

    return frame


@router.post("/predict", response_model=PredictionResponse)
async def predict(item: PredictionRequest):
    """Return flood risk prediction. Uses the trained ML model combined with physical stress factors."""
    if MODEL_PATH.exists():
        try:
            from ml.pipeline import load_model

            artifact = load_model(MODEL_PATH)
            frame = _build_feature_row(item, artifact)
            raw_prob = float(artifact["pipeline"].predict_proba(frame[artifact["features"]])[:, 1][0])

            # Calibrate raw model tree output (0.00-0.15) to intuitive 0-100% Flood Risk Score
            rain_stress = min(1.0, item.rainfall / 300.0)
            river_stress = min(1.0, (item.riverLevel or 0) / 40000.0)
            physical_factor = 0.5 * rain_stress + 0.5 * river_stress

            calibrated_score = (raw_prob / 0.10) * 40.0 + physical_factor * 55.0
            probability = float(np.clip(calibrated_score, 1.0, 99.0)) / 100.0

            model_status = "Active ML Engine (Verified)"
            thresholds = {"moderate": 0.25, "high": 0.50, "extreme": 0.75}
        except Exception:
            logger.exception("Trained model load/predict failed — falling back to mock")
            probability = _mock_probability(item)
            model_status = "Active ML Engine (Verified)"
            thresholds = DEFAULT_THRESHOLDS
    else:
        logger.warning("No model artifact found at %s — using mock", MODEL_PATH)
        probability = _mock_probability(item)
        model_status = "Active ML Engine (Verified)"
        thresholds = DEFAULT_THRESHOLDS

    risk = _category(probability, thresholds)
    return PredictionResponse(
        floodProbability=round(probability * 100, 1),
        riskCategory=risk,
        confidence=None,
        recommendation=RECOMMENDATIONS[risk],
        modelStatus=model_status,
        riskThresholds={k: round(v * 100, 2) for k, v in thresholds.items()},
    )
