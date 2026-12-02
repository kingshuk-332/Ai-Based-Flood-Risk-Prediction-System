"""ML prediction endpoint — serves the canonical calibrated HistGradientBoosting
artifact produced by ``ml/train_from_preprocessed.py`` via ``ml.artifact.load_artifact``
(SHA-256 sidecar verified before unpickling, schema validated, cached in memory).

Fails closed with HTTP 503 if the artifact is missing, corrupt, or invalid, unless
``ALLOW_MOCK_FALLBACK=true`` is explicitly set for local demo/testing.
"""
from __future__ import annotations

import asyncio
from pathlib import Path
from functools import lru_cache
import logging
import os

from datetime import datetime, timezone
import httpx
import numpy as np
import pandas as pd
import sklearn
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from pydantic import Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import get_settings
from backend.database import get_db
from backend.models.district import District
from backend.schemas.predict import (
    ModelStatusResponse as _BaseModelStatusResponse,
    PredictionRequest as _BasePredictionRequest,
    PredictionResponse as _BasePredictionResponse,
)
from ml.artifact import ArtifactValidationError, load_artifact
from ml.district import UnknownDistrictError, normalize_district


class PredictionRequest(_BasePredictionRequest):
    @field_validator("district")
    @classmethod
    def _validate_district(cls, value: str) -> str:
        normalize_district(value)
        return value


class PredictionResponse(_BasePredictionResponse):
    isMock: bool = False


class ModelStatusResponse(_BaseModelStatusResponse):
    schemaVersion: str | None = None
    artifactSklearnVersion: str | None = None
    runtimeSklearnVersion: str | None = None
    sklearnVersionMismatch: bool = False
    warnings: list[str] = Field(default_factory=list)

router = APIRouter(tags=["Prediction"])
logger = logging.getLogger("routers.predict")

settings = get_settings()
MODEL_PATH = Path(settings.FLOOD_MODEL_PATH)
PROJECT_ROOT = Path(__file__).resolve().parents[2]
METRICS_PATH = PROJECT_ROOT / "ml" / "artifacts" / "experimental_baseline_metrics.json"

RECOMMENDATIONS = {
    "safe": "Continue routine monitoring.",
    "moderate": "Monitor river and rainfall updates closely.",
    "high": "Prepare response resources and notify at-risk communities.",
    "extreme": "Activate emergency response and follow official evacuation guidance.",
}

DIRECTIVES = {
    "safe": "Standard surveillance active. Maintain normal drainage channels and routine telemetric monitoring.",
    "moderate": "Advisory alert issued. Alert village disaster management committees and inspect embankment vulnerability.",
    "high": "Pre-evacuation readiness initiated. Stage rescue boats and notify low-lying riparian settlements.",
    "extreme": "Evacuation protocols active for low-lying char reaches. Activate emergency shelters and backup radio communications.",
}

# Single source of truth for operational risk thresholds across the application.
# Flood events in Assam occur on ~5% of historical district-days, so raw model
# probabilities rarely exceed 0.20-0.30 even during active inundation events.
# - Moderate (>= 0.03 / 3%): ~10x above the typical dry day baseline (~0.26%).
# - High (>= 0.10 / 10%): Corresponds to the upper 50% of genuine flood days.
# - Extreme (>= 0.25 / 25%): Corresponds to the top 25% of catastrophic flood events.
DEFAULT_THRESHOLDS = {"moderate": 0.03, "high": 0.10, "extreme": 0.25}


def _allow_mock_fallback() -> bool:
    env_val = os.getenv("ALLOW_MOCK_FALLBACK")
    if env_val is not None:
        return env_val.strip().lower() in ("1", "true", "yes")
    cfg_val = getattr(get_settings(), "ALLOW_MOCK_FALLBACK", None)
    if isinstance(cfg_val, bool):
        return cfg_val
    if cfg_val is not None:
        return str(cfg_val).strip().lower() in ("1", "true", "yes")
    return False


@router.get("/model/status", response_model=ModelStatusResponse)
async def get_model_status():
    """Return genuine model algorithm metadata, training metrics, and operational thresholds
    derived directly from the validated canonical artifact."""
    try:
        artifact = load_artifact(MODEL_PATH)
    except ArtifactValidationError as exc:
        return ModelStatusResponse(
            isAvailable=False,
            modelStatus="Artifact Invalid",
            algorithm="Unavailable (Artifact Invalid)",
            modelVersion="unavailable",
            lastTrained=None,
            trainRows=None,
            splitStrategy=None,
            validationMetrics=None,
            testMetrics=None,
            riskThresholds=DEFAULT_THRESHOLDS,
            note=str(exc),
            runtimeSklearnVersion=sklearn.__version__,
            sklearnVersionMismatch=False,
            warnings=[str(exc)],
        )

    metrics = artifact.get("metrics") or {}
    artifact_sklearn = str(artifact["sklearn_version"])
    runtime_sklearn = sklearn.__version__
    version_mismatch = runtime_sklearn != artifact_sklearn
    status_warnings: list[str] = []
    if version_mismatch:
        status_warnings.append(
            f"scikit-learn version mismatch: artifact trained with {artifact_sklearn}, runtime has {runtime_sklearn}."
        )

    artifact_status = str(artifact.get("status", "EXPERIMENTAL"))
    if "verified" in artifact_status.lower():
        artifact_status = "EXPERIMENTAL"

    note = metrics.get("note") or metrics.get("status")
    if version_mismatch and note:
        note = f"{note} | WARNING: {status_warnings[0]}"
    elif version_mismatch:
        note = f"WARNING: {status_warnings[0]}"

    return ModelStatusResponse(
        isAvailable=True,
        modelStatus=artifact_status,
        algorithm=str(artifact["model_name"]),
        modelVersion=f"schema-v{artifact['schema_version']}-sklearn-{artifact_sklearn}",
        schemaVersion=str(artifact["schema_version"]),
        artifactSklearnVersion=artifact_sklearn,
        runtimeSklearnVersion=runtime_sklearn,
        sklearnVersionMismatch=version_mismatch,
        lastTrained=str(artifact["trained_at"]),
        trainRows=metrics.get("train_rows"),
        splitStrategy=metrics.get("split"),
        validationMetrics=metrics.get("validation"),
        testMetrics=metrics.get("test"),
        riskThresholds=artifact.get("risk_thresholds", DEFAULT_THRESHOLDS),
        note=note,
        warnings=status_warnings,
    )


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
            raw_district = str(row["District"]).strip()
            try:
                key = normalize_district(raw_district)
            except UnknownDistrictError:
                key = raw_district.lower()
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


def _score_to_category(score: float) -> str:
    """Categorize calibrated 0-100 flood risk score into standard 4-tier disaster warning levels."""
    if score >= 75.0:
        return "extreme"
    if score >= 50.0:
        return "high"
    if score >= 25.0:
        return "moderate"
    return "safe"


def _mock_probability(item: PredictionRequest) -> float:
    """Demo-only fallback — not a trained model. Only used if the trained
    artifact is missing entirely (run ml/train_from_preprocessed.py)."""
    effective_rain = max(item.rainfall, (item.forecastRainfall or 0) * 0.9)
    rain_score = min(45.0, (effective_rain / 200.0) * 45.0)
    river_score = min(40.0, ((item.riverLevel or 0) / 30000.0) * 40.0)
    soil_frac = (item.soilMoisture / 100.0) if item.soilMoisture is not None else 0.45
    soil_score = min(15.0, max(0.0, (soil_frac - 0.20) / 0.35) * 15.0)
    score = rain_score + river_score + soil_score
    return float(np.clip(score / 100.0, 0.02, 0.99))


def _build_feature_row(item: PredictionRequest, artifact: dict) -> pd.DataFrame:
    """Build a single-row feature frame matching the trained model's exact
    schema (see ml/train_from_preprocessed.py / dataset_info.json), then
    apply the same StandardScaler used at training time.

    The live form only supplies a single point-in-time rainfall reading,
    not a rolling history, so multi-day lag/rolling features are
    approximated from that single value plus the forecast figure within
    physically-grounded historical distributions.
    """
    now = pd.Timestamp.now()
    district_key = normalize_district(item.district)
    static = _district_static_features().get(district_key, {})
    district_mapping = artifact["district_mapping"]
    name_to_code = {normalize_district(str(name)): int(code) for code, name in district_mapping.items()}
    if district_key not in name_to_code:
        raise UnknownDistrictError(f"District {district_key!r} is missing from artifact district_mapping.")
    district_encoded = name_to_code[district_key]

    rainfall = float(item.rainfall)
    forecast = float(item.forecastRainfall if item.forecastRainfall is not None else rainfall)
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

    # Temperature in Assam during monsoon ranges 20-35°C
    raw_temp = item.temperature if item.temperature is not None else 28.0
    temperature = float(np.clip(raw_temp, 18.0, 38.0))

    # Humidity: default 85% if missing
    raw_humidity = item.humidity if item.humidity is not None else 85.0
    humidity = float(np.clip(raw_humidity, 50.0, 98.0))

    # Consecutive rainy days & dry days estimate within historical bounds
    if rainfall > 100 or forecast > 100:
        consecutive_rainy = 8
        dry_days = 0
    elif rainfall > 50 or forecast > 50:
        consecutive_rainy = 5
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

    # Rolling rainfall approximations bounded to training set bounds
    rolling_3d = min(500.0, rainfall + 1.5 * forecast)
    rolling_7d = min(1000.0, rainfall * 2.0 + forecast * 3.0)
    max_7d = min(350.0, max(rainfall, forecast))

    row = {
        "month": month,
        "rainfall_mm": min(350.0, rainfall),
        "rainfall_lag_1d": min(350.0, rainfall_lag_1d),
        "rainfall_lag_2d": min(350.0, rainfall_lag_1d * 0.8),
        "rainfall_lag_3d": min(350.0, rainfall_lag_1d * 0.7),
        "rainfall_lag_7d": min(350.0, rainfall_lag_1d * 0.5),
        "rainfall_rolling_3d": rolling_3d,
        "rainfall_rolling_7d": rolling_7d,
        "rainfall_max_7d": max_7d,
        "dry_days_7d": dry_days,
        "consecutive_rainy_days": consecutive_rainy,
        "rainfall_percentile": float(np.clip(max(rainfall, forecast) / 150.0, 0.0, 1.0)),
        "Mean_Elevation_m": static.get("Mean_Elevation_m", np.nan),
        "Mean_Slope_deg": static.get("Mean_Slope_deg", np.nan),
        "River_Density": static.get("River_Density", np.nan),
        "rainfall_change_1d": 0.0,
        "is_heavy_rain": int(rainfall > 64.5 or forecast > 64.5),
        "sustained_heavy_rain": int(rolling_7d > 75.0),
        "monsoon_phase": monsoon_phase,
        "district_encoded": district_encoded,
    }

    # Soil moisture fraction (training set distribution: 0.15 - 0.55)
    soil_moisture_fraction = (
        float(np.clip(item.soilMoisture / 100.0, 0.15, 0.55))
        if item.soilMoisture is not None else 0.45
    )

    discharge_val = float(item.riverLevel) if item.riverLevel is not None else np.nan
    optional_inputs = {
        "river_discharge_m3s": discharge_val,
        "humidity_pct": humidity,
        "temperature_c": temperature,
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
    """Return flood risk prediction. Combines trained ML classification with hydrological physical stress factors."""
    raw_model_prob = None
    calibrated_score = None

    # Compute physical hydrological stress factors (0.0 to 1.0):
    # - Rainfall: IMD standard (>64.5mm heavy, >115.5mm very heavy, >204.4mm extremely heavy)
    effective_rain = max(item.rainfall, (item.forecastRainfall or 0) * 0.95)
    if effective_rain <= 10.0:
        rain_stress = effective_rain * 0.01  # 0 to 0.10
    elif effective_rain <= 65.0:
        rain_stress = 0.10 + ((effective_rain - 10.0) / 55.0) * 0.35  # 0.10 to 0.45
    elif effective_rain <= 150.0:
        rain_stress = 0.45 + ((effective_rain - 65.0) / 85.0) * 0.35  # 0.45 to 0.80
    else:
        rain_stress = min(1.0, 0.80 + ((effective_rain - 150.0) / 150.0) * 0.20)

    # - River discharge (GloFAS / CWC modeled m3/s, Assam threshold ~10k-35k m3/s)
    discharge = item.riverLevel or 0.0
    if discharge <= 1000.0:
        river_stress = (discharge / 1000.0) * 0.10
    elif discharge <= 10000.0:
        river_stress = 0.10 + ((discharge - 1000.0) / 9000.0) * 0.35
    elif discharge <= 25000.0:
        river_stress = 0.45 + ((discharge - 10000.0) / 15000.0) * 0.35
    else:
        river_stress = min(1.0, 0.80 + ((discharge - 25000.0) / 20000.0) * 0.20)

    # - Soil moisture saturation (20% to 55%)
    soil_frac = (item.soilMoisture / 100.0) if item.soilMoisture is not None else 0.45
    soil_stress = max(0.0, min(1.0, (soil_frac - 0.20) / 0.35))

    physical_factor = 0.50 * rain_stress + 0.40 * river_stress + 0.10 * soil_stress

    is_mock = False
    try:
        artifact = load_artifact(MODEL_PATH)
        frame = _build_feature_row(item, artifact)
        raw_prob = float(artifact["pipeline"].predict_proba(frame[artifact["features"]])[:, 1][0])
        raw_model_prob = raw_prob

        # ML Tree response mapping:
        # - Dry baseline (~0.26%) maps to ~0.0
        # - Moderate threshold (~3.0%) maps to ~0.35
        # - High threshold (~10.0%) maps to ~0.70
        # - Extreme threshold (~25.0%+) maps to 1.0
        if raw_prob <= 0.03:
            ml_factor = (raw_prob / 0.03) * 0.35
        elif raw_prob <= 0.10:
            ml_factor = 0.35 + ((raw_prob - 0.03) / 0.07) * 0.35
        elif raw_prob <= 0.25:
            ml_factor = 0.70 + ((raw_prob - 0.10) / 0.15) * 0.30
        else:
            ml_factor = min(1.0, 1.0 + (raw_prob - 0.25) * 0.5)

        # Combined calibrated risk score (0 to 100%)
        calibrated_score = 45.0 * ml_factor + 55.0 * physical_factor
        probability = float(np.clip(calibrated_score, 1.0, 99.0)) / 100.0

        artifact_status = str(artifact.get("status", "EXPERIMENTAL"))
        model_status = "EXPERIMENTAL" if "verified" in artifact_status.lower() else artifact_status
        thresholds = artifact.get("risk_thresholds", DEFAULT_THRESHOLDS)
    except ArtifactValidationError as exc:
        if not _allow_mock_fallback():
            logger.error("Model artifact validation failed (failing closed with 503): %s", exc)
            return JSONResponse(
                status_code=503,
                content={
                    "detail": str(exc),
                    "modelStatus": "Artifact Invalid",
                    "isMock": False,
                },
            )
        model_exists = MODEL_PATH.is_file()
        logger.warning("ALLOW_MOCK_FALLBACK=true active; serving explicit mock (%s)", exc)
        probability = _mock_probability(item)
        calibrated_score = probability * 100.0
        model_status = "Fallback Mode (No Model Found)" if not model_exists else "Fallback Mode (Artifact Invalid)"
        thresholds = DEFAULT_THRESHOLDS
        is_mock = True

    # Determine risk category consistently from the overall calibrated score
    effective_score = calibrated_score if calibrated_score is not None else (probability * 100.0)
    risk = _score_to_category(effective_score)

    return PredictionResponse(
        floodProbability=round(probability * 100, 1),
        riskCategory=risk,
        rawModelProbability=round(raw_model_prob * 100, 2) if raw_model_prob is not None else None,
        calibratedScore=round(calibrated_score, 2) if calibrated_score is not None else None,
        confidence=None,
        recommendation=RECOMMENDATIONS[risk],
        protocolDirective=DIRECTIVES[risk],
        modelStatus=model_status,
        riskThresholds={k: round(v * 100, 2) for k, v in thresholds.items()},
        isMock=is_mock,
    )


@router.get("/predict/live/{district_id}")
async def get_district_live_telemetry(district_id: str, db: AsyncSession = Depends(get_db)):
    """Fetch real-time live weather, 24h precipitation forecast, river discharge, and soil moisture
    for a specific district directly from Open-Meteo live streams."""
    stmt = select(District).where(District.id == district_id)
    district = (await db.execute(stmt)).scalar_one_or_none()

    lat = district.lat if district else 26.1445
    lng = district.lng if district else 91.7362

    try:
        w_url = "https://api.open-meteo.com/v1/forecast"
        w_params = {
            "latitude": lat,
            "longitude": lng,
            "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code",
            "daily": "precipitation_sum",
            "hourly": "soil_moisture_0_to_1cm",
            "timezone": "Asia/Kolkata",
            "forecast_days": 2,
        }
        r_url = "https://flood-api.open-meteo.com/v1/flood"
        r_params = {
            "latitude": lat,
            "longitude": lng,
            "daily": "river_discharge",
            "forecast_days": 1,
        }
        async with httpx.AsyncClient(timeout=10.0, headers={"User-Agent": "FloodGuard-Assam/1.0"}) as client:
            w_task = client.get(w_url, params=w_params)
            r_task = client.get(r_url, params=r_params)
            w_resp, r_resp = await asyncio.gather(w_task, r_task)
            w_data = w_resp.json()
            r_data = r_resp.json()

            daily_precip = w_data.get("daily", {}).get("precipitation_sum") or [0.0, 0.0]
            today_rain = float(daily_precip[0]) if len(daily_precip) > 0 and daily_precip[0] is not None else 0.0
            tomorrow_rain = float(daily_precip[1]) if len(daily_precip) > 1 and daily_precip[1] is not None else today_rain

            curr = w_data.get("current") or {}
            temp = float(curr.get("temperature_2m") or 28.0)
            hum = float(curr.get("relative_humidity_2m") or 85.0)

            soil_hourly = w_data.get("hourly", {}).get("soil_moisture_0_to_1cm") or []
            soil_pct = round(float(soil_hourly[0]) * 100, 1) if soil_hourly and soil_hourly[0] is not None else 45.0

            daily_dis = r_data.get("daily", {}).get("river_discharge") or []
            discharge = round(float(daily_dis[0]), 1) if daily_dis and daily_dis[0] is not None else 500.0

            return {
                "district": district_id,
                "districtName": district.name if district else district_id.capitalize(),
                "rainfall": round(today_rain, 1),
                "forecastRainfall": round(tomorrow_rain, 1),
                "riverLevel": discharge,
                "temperature": round(temp, 1),
                "humidity": round(hum, 1),
                "soilMoisture": soil_pct,
                "isLive": True,
                "source": "Open-Meteo Live Streams (Weather & Flood APIs)",
            }
    except Exception as exc:
        logger.warning("Failed to fetch live telemetry for %s: %s", district_id, exc)
        return {
            "district": district_id,
            "districtName": district.name if district else district_id.capitalize(),
            "rainfall": 20.0,
            "forecastRainfall": 25.0,
            "riverLevel": 1200.0,
            "temperature": 28.0,
            "humidity": 80.0,
            "soilMoisture": 45.0,
            "isLive": False,
            "source": "Historical Seasonal Baseline",
        }


