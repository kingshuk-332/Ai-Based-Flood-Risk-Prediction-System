"""ML prediction endpoint — serves the canonical calibrated HistGradientBoosting
artifact produced by ``ml/train_from_preprocessed.py`` via ``ml.artifact.load_artifact``
(SHA-256 sidecar verified before unpickling, schema validated, cached in memory).

Fails closed with HTTP 503 if the artifact is missing, corrupt, or invalid, unless
``ALLOW_MOCK_FALLBACK=true`` is explicitly set for local demo/testing.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from functools import lru_cache
import ipaddress
import logging
import math
import os
from pathlib import Path
import time

import anyio.to_thread
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
import httpx
import numpy as np
import pandas as pd
from pydantic import Field, field_validator, model_validator
import sklearn
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from threadpoolctl import ThreadpoolController

from backend.config import get_settings
from backend.database import get_db
from backend.models.district import District
from backend.schemas.predict import (
    ModelStatusResponse as _BaseModelStatusResponse,
    PredictionRequest as _BasePredictionRequest,
    PredictionResponse as _BasePredictionResponse,
)
from backend.services.live_river import clear_river_cache
from backend.services.live_weather import clear_weather_cache
from ml.artifact import ArtifactValidationError, load_artifact
from ml.district import UnknownDistrictError, normalize_district


MAX_DAILY_RAINFALL_MM = 2500.0
MAX_RIVER_DISCHARGE_M3S = 150000.0


class PredictionRequest(_BasePredictionRequest):
    rainfall: float = Field(
        ge=0,
        le=MAX_DAILY_RAINFALL_MM,
        allow_inf_nan=False,
        description="Current daily rainfall in mm (0 to 2500 mm)",
    )
    forecastRainfall: float = Field(
        default=0.0,
        ge=0,
        le=MAX_DAILY_RAINFALL_MM,
        allow_inf_nan=False,
        description="Forecast next 24h rainfall in mm (0 to 2500 mm)",
    )
    riverDischargeM3s: float | None = Field(
        default=None,
        ge=0,
        le=MAX_RIVER_DISCHARGE_M3S,
        allow_inf_nan=False,
        description="Modelled river discharge in m3/s (0 to 150000 m3/s)",
    )
    riverLevel: float | None = Field(
        default=None,
        ge=0,
        le=MAX_RIVER_DISCHARGE_M3S,
        allow_inf_nan=False,
        deprecated=True,
        description="Deprecated alias for riverDischargeM3s (m3/s); retained for one release.",
    )
    temperature: float | None = Field(default=None, ge=-20.0, le=60.0, allow_inf_nan=False)
    humidity: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    soilMoisture: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    month: int | None = Field(default=None, ge=1, le=12, description="Optional observation month (1-12)")

    # Optional multi-day hydrological & meteorological history fields
    rainfallLag1d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM, allow_inf_nan=False)
    rainfallLag2d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM, allow_inf_nan=False)
    rainfallLag3d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM, allow_inf_nan=False)
    rainfallLag7d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM, allow_inf_nan=False)
    rainfall3d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM * 3, allow_inf_nan=False)
    rainfall7d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM * 7, allow_inf_nan=False)
    rainfall14d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM * 14, allow_inf_nan=False)
    rainfallMax7d: float | None = Field(default=None, ge=0, le=MAX_DAILY_RAINFALL_MM, allow_inf_nan=False)
    dryDays7d: int | None = Field(default=None, ge=0, le=7)
    consecutiveRainyDays: int | None = Field(default=None, ge=0, le=365)
    riverDischargeLag1d: float | None = Field(default=None, ge=0, le=MAX_RIVER_DISCHARGE_M3S, allow_inf_nan=False)
    riverDischarge3d: float | None = Field(default=None, ge=0, le=MAX_RIVER_DISCHARGE_M3S, allow_inf_nan=False)
    riverDischarge7d: float | None = Field(default=None, ge=0, le=MAX_RIVER_DISCHARGE_M3S, allow_inf_nan=False)
    temperatureLag1d: float | None = Field(default=None, ge=-20.0, le=60.0, allow_inf_nan=False)
    temperature3d: float | None = Field(default=None, ge=-20.0, le=60.0, allow_inf_nan=False)
    temperature7d: float | None = Field(default=None, ge=-20.0, le=60.0, allow_inf_nan=False)
    humidityLag1d: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    humidity3d: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    humidity7d: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    soilMoistureLag1d: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    soilMoisture3d: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    soilMoisture7d: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)

    @field_validator("district")
    @classmethod
    def _validate_district(cls, value: str) -> str:
        normalize_district(value)
        return value

    @model_validator(mode="before")
    @classmethod
    def _resolve_deprecated_river_level(cls, data):
        if isinstance(data, dict) and data.get("riverDischargeM3s") is None and data.get("riverLevel") is not None:
            return {**data, "riverDischargeM3s": data["riverLevel"]}
        return data


class PredictionResponse(_BasePredictionResponse):
    physicalFactor: float | None = None
    mlFactor: float | None = None
    inputQuality: str = "approximated"
    approximatedFeatures: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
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

DEFAULT_THRESHOLDS = {"moderate": 0.03, "high": 0.10, "extreme": 0.25}
ML_BLEND_WEIGHT = 0.45
PHYSICAL_BLEND_WEIGHT = 0.55

PREDICT_MAX_REQUESTS = 120
PREDICT_LIVE_MAX_REQUESTS = 60
PREDICT_RATE_WINDOW_SECONDS = 60
_local_predict_buckets: dict[tuple[str, str], list[float]] = {}


def _resolve_client_ip(request: Request) -> str:
    try:
        from backend.rate_limit import get_client_ip as shared_get_client_ip

        return shared_get_client_ip(request)
    except ImportError:
        pass

    direct_host = request.client.host if request.client and request.client.host else "unknown"
    trusted_raw = str(getattr(get_settings(), "TRUSTED_PROXIES", "") or os.getenv("TRUSTED_PROXIES", ""))
    if trusted_raw and direct_host:
        entries = [e.strip() for e in trusted_raw.split(",") if e.strip()]
        trusted = "*" in entries or direct_host in entries
        if not trusted:
            try:
                host_ip = ipaddress.ip_address(direct_host)
                for entry in entries:
                    if "/" in entry:
                        try:
                            if host_ip in ipaddress.ip_network(entry, strict=False):
                                trusted = True
                                break
                        except ValueError:
                            continue
            except ValueError:
                pass
        if trusted:
            xff = request.headers.get("x-forwarded-for", "")
            if xff:
                first_hop = xff.split(",")[0].strip()
                if first_hop:
                    return first_hop
    return direct_host


def _enforce_predict_rate_limit(request: Request, bucket: str, max_requests: int) -> None:
    client_ip = _resolve_client_ip(request)
    try:
        from backend.rate_limit import get_rate_limiter

        allowed, retry_after = get_rate_limiter().check(
            bucket,
            client_ip,
            max_attempts=max_requests,
            window_seconds=PREDICT_RATE_WINDOW_SECONDS,
        )
    except ImportError:
        now = time.monotonic()
        key = (bucket, client_ip)
        active = [ts for ts in _local_predict_buckets.get(key, []) if now - ts < PREDICT_RATE_WINDOW_SECONDS]
        if len(active) >= max_requests:
            retry_after = max(1, math.ceil(PREDICT_RATE_WINDOW_SECONDS - (now - active[0])))
            _local_predict_buckets[key] = active
            allowed = False
        else:
            active.append(now)
            _local_predict_buckets[key] = active
            allowed = True
            retry_after = 0

    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded for {bucket}. Retry in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )


def reset_predict_rate_limit() -> None:
    """Clear in-memory rate-limit counters (exposed for deterministic test isolation)."""
    _local_predict_buckets.clear()
    try:
        from backend.rate_limit import reset_rate_limiter

        reset_rate_limiter()
    except ImportError:
        pass


reset_rate_limit = reset_predict_rate_limit


def _current_timestamp():
    return datetime.now(timezone.utc)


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
    """Real per-district static geography features (elevation, slope, river density)."""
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
    """Single source of truth mapping probability (0..1) to 4-tier flood risk category."""
    if probability < thresholds["moderate"]:
        return "safe"
    if probability < thresholds["high"]:
        return "moderate"
    if probability < thresholds["extreme"]:
        return "high"
    return "extreme"


def _compute_physical_factor(item: PredictionRequest) -> float:
    """Monotonic hydrological stress factor in [0.0, 1.0] combining rainfall, discharge, and soil moisture."""
    rainfall = float(item.rainfall)
    forecast = float(item.forecastRainfall if item.forecastRainfall is not None else rainfall)
    effective_rain = 0.80 * rainfall + 0.20 * max(rainfall, forecast)

    if effective_rain <= 15.0:
        rain_stress = (effective_rain / 15.0) * 0.02
    elif effective_rain <= 65.0:
        rain_stress = 0.02 + ((effective_rain - 15.0) / 50.0) * 0.12
    elif effective_rain <= 150.0:
        rain_stress = 0.14 + ((effective_rain - 65.0) / 85.0) * 0.36
    else:
        rain_stress = min(1.0, 0.50 + ((effective_rain - 150.0) / 150.0) * 0.50)

    discharge = float(item.riverDischargeM3s or 0.0)
    if discharge <= 2000.0:
        river_stress = (discharge / 2000.0) * 0.02
    elif discharge <= 10000.0:
        river_stress = 0.02 + ((discharge - 2000.0) / 8000.0) * 0.12
    elif discharge <= 25000.0:
        river_stress = 0.14 + ((discharge - 10000.0) / 15000.0) * 0.36
    else:
        river_stress = min(1.0, 0.50 + ((discharge - 25000.0) / 15000.0) * 0.50)

    soil_frac = (item.soilMoisture / 100.0) if item.soilMoisture is not None else 0.40
    if soil_frac <= 0.30:
        soil_stress = 0.0
    else:
        soil_stress = min(1.0, (soil_frac - 0.30) / 0.25)

    return float(0.50 * rain_stress + 0.40 * river_stress + 0.10 * soil_stress)


def _compute_ml_factor(raw_prob: float, thresholds: dict) -> float:
    """Monotonic mapping of calibrated model probability onto the [0.0, 1.0] risk factor scale."""
    mod_cut = float(thresholds.get("moderate", 0.03))
    high_cut = float(thresholds.get("high", 0.10))
    ext_cut = float(thresholds.get("extreme", 0.25))

    if raw_prob <= mod_cut:
        return (raw_prob / max(mod_cut, 1e-6)) * mod_cut
    if raw_prob <= high_cut:
        return mod_cut + ((raw_prob - mod_cut) / max(high_cut - mod_cut, 1e-6)) * (0.55 - mod_cut)
    if raw_prob <= ext_cut:
        return 0.55 + ((raw_prob - high_cut) / max(ext_cut - high_cut, 1e-6)) * 0.35
    return min(1.0, 0.90 + ((raw_prob - ext_cut) / 0.15) * 0.10)


def _mock_probability(item: PredictionRequest) -> float:
    """Explicit opt-in fallback used ONLY when ALLOW_MOCK_FALLBACK=true."""
    return float(np.clip(_compute_physical_factor(item), 0.005, 0.99))


def _monsoon_phase_for_month(month: int) -> int:
    """Match exact encoding in ml/rebuild_preprocessed_with_extra_features.py."""
    if month in (5, 6):
        return 0
    if month in (7, 8):
        return 1
    if month in (9, 10, 11):
        return 2
    return 0


def _inspect_feature_row(
    item: PredictionRequest,
    artifact: dict,
) -> tuple[pd.DataFrame, list[str], list[str]]:
    """Build single-row scaled feature DataFrame plus (approximated_features, warnings)."""
    now = _current_timestamp()
    month = int(item.month if item.month is not None else now.month)
    monsoon_phase = _monsoon_phase_for_month(month)
    req_warnings: list[str] = [] if month in (5, 6, 7, 8, 9, 10) else ["off-season input"]

    district_key = normalize_district(item.district)
    static = _district_static_features().get(district_key, {})
    helpers = _artifact_fast_helpers(artifact)
    name_to_code = helpers["name_to_code"]
    if district_key not in name_to_code:
        raise UnknownDistrictError(f"District {district_key!r} is missing from artifact district_mapping.")
    district_encoded = name_to_code[district_key]

    approximated: list[str] = []
    rainfall = float(item.rainfall)
    forecast = float(item.forecastRainfall if item.forecastRainfall is not None else rainfall)

    core_rain_history_given = all(
        v is not None
        for v in (item.rainfallLag1d, item.rainfallLag2d, item.rainfall3d, item.rainfall7d, item.rainfall14d)
    )

    if item.rainfallLag1d is not None:
        lag_1d = float(item.rainfallLag1d)
        rain_change_1d = rainfall - lag_1d
    else:
        lag_1d = rainfall * 0.85
        rain_change_1d = rainfall - lag_1d
        approximated.append("rainfall_lag_1d")
        approximated.append("rainfall_change_1d")

    if item.rainfallLag2d is not None:
        lag_2d = float(item.rainfallLag2d)
    else:
        lag_2d = rainfall * 0.70
        approximated.append("rainfall_lag_2d")

    if item.rainfallLag3d is not None:
        lag_3d = float(item.rainfallLag3d)
    elif core_rain_history_given:
        lag_3d = max(0.0, float(item.rainfall7d - item.rainfall3d) / 4.0)  # type: ignore[operator]
    else:
        lag_3d = rainfall * 0.60
        approximated.append("rainfall_lag_3d")

    if item.rainfallLag7d is not None:
        lag_7d = float(item.rainfallLag7d)
    elif core_rain_history_given:
        lag_7d = max(0.0, float(item.rainfall14d - item.rainfall7d) / 7.0)  # type: ignore[operator]
    else:
        lag_7d = rainfall * 0.45
        approximated.append("rainfall_lag_7d")

    if item.rainfall3d is not None:
        rolling_3d = float(item.rainfall3d)
    else:
        rolling_3d = min(500.0, rainfall + lag_1d + lag_2d)
        approximated.append("rainfall_rolling_3d")

    if item.rainfall7d is not None:
        rolling_7d = float(item.rainfall7d)
    else:
        rolling_7d = min(1000.0, rolling_3d + 2.0 * max(rainfall, forecast))
        approximated.append("rainfall_rolling_7d")

    if item.rainfallMax7d is not None:
        max_7d = float(item.rainfallMax7d)
    elif core_rain_history_given:
        max_7d = max(rainfall, lag_1d, lag_2d, lag_3d, rolling_7d / 7.0)
    else:
        max_7d = min(350.0, max(rainfall, lag_1d))
        approximated.append("rainfall_max_7d")

    if item.consecutiveRainyDays is not None and item.dryDays7d is not None:
        consecutive_rainy = int(item.consecutiveRainyDays)
        dry_days = int(item.dryDays7d)
    elif core_rain_history_given:
        recent_days = [rainfall, lag_1d, lag_2d, lag_3d]
        consecutive_rainy = 0
        for val in recent_days:
            if val >= 2.5:
                consecutive_rainy += 1
            else:
                break
        dry_days = sum(1 for val in recent_days if val < 2.5)
    else:
        if rainfall > 100:
            consecutive_rainy, dry_days = 8, 0
        elif rainfall > 50:
            consecutive_rainy, dry_days = 5, 0
        elif rainfall > 10:
            consecutive_rainy, dry_days = 3, 1
        elif rainfall > 0:
            consecutive_rainy, dry_days = 1, 3
        else:
            consecutive_rainy, dry_days = 0, 7
        approximated.extend(["dry_days_7d", "consecutive_rainy_days"])

    if item.temperature is not None:
        temperature = float(np.clip(item.temperature, 18.0, 38.0))
    else:
        temperature = 28.0
        approximated.append("temperature_c")

    temp_lag_1d = float(item.temperatureLag1d) if item.temperatureLag1d is not None else temperature
    temp_3d = float(item.temperature3d) if item.temperature3d is not None else temperature
    temp_7d = float(item.temperature7d) if item.temperature7d is not None else temperature
    if item.temperature is None:
        approximated.extend(["temperature_c_lag_1d", "temperature_c_rolling_3d", "temperature_c_rolling_7d"])

    if item.humidity is not None:
        humidity = float(np.clip(item.humidity, 50.0, 98.0))
    else:
        humidity = 85.0
        approximated.append("humidity_pct")

    hum_lag_1d = float(item.humidityLag1d) if item.humidityLag1d is not None else humidity
    hum_3d = float(item.humidity3d) if item.humidity3d is not None else humidity
    hum_7d = float(item.humidity7d) if item.humidity7d is not None else humidity
    if item.humidity is None:
        approximated.extend(["humidity_pct_lag_1d", "humidity_pct_rolling_3d", "humidity_pct_rolling_7d"])

    if item.soilMoisture is not None:
        soil_moisture_fraction = float(np.clip(item.soilMoisture / 100.0, 0.15, 0.55))
    else:
        soil_moisture_fraction = 0.40
        approximated.append("soil_moisture_pct")

    soil_lag_1d = (
        float(np.clip(item.soilMoistureLag1d / 100.0, 0.15, 0.55))
        if item.soilMoistureLag1d is not None
        else soil_moisture_fraction
    )
    soil_3d = (
        float(np.clip(item.soilMoisture3d / 100.0, 0.15, 0.55))
        if item.soilMoisture3d is not None
        else soil_moisture_fraction
    )
    soil_7d = (
        float(np.clip(item.soilMoisture7d / 100.0, 0.15, 0.55))
        if item.soilMoisture7d is not None
        else soil_moisture_fraction
    )
    if item.soilMoisture is None:
        approximated.extend(["soil_moisture_pct_lag_1d", "soil_moisture_pct_rolling_3d", "soil_moisture_pct_rolling_7d"])

    if item.riverDischargeM3s is not None:
        discharge_val = float(item.riverDischargeM3s)
    else:
        discharge_val = 0.0
        approximated.append("river_discharge_m3s")

    if item.riverDischargeLag1d is not None:
        discharge_lag_1d = float(item.riverDischargeLag1d)
    else:
        discharge_lag_1d = discharge_val
        approximated.append("river_discharge_m3s_lag_1d")

    if item.riverDischarge3d is not None:
        discharge_3d = float(item.riverDischarge3d)
    else:
        discharge_3d = discharge_val
        approximated.append("river_discharge_m3s_rolling_3d")

    if item.riverDischarge7d is not None:
        discharge_7d = float(item.riverDischarge7d)
    elif item.riverDischargeLag1d is not None and item.riverDischarge3d is not None:
        discharge_7d = 0.5 * discharge_3d + 0.5 * discharge_lag_1d
    else:
        discharge_7d = discharge_val
        approximated.append("river_discharge_m3s_rolling_7d")

    row = {
        "month": month,
        "rainfall_mm": min(500.0, rainfall),
        "rainfall_lag_1d": min(500.0, lag_1d),
        "rainfall_lag_2d": min(500.0, lag_2d),
        "rainfall_lag_3d": min(500.0, lag_3d),
        "rainfall_lag_7d": min(500.0, lag_7d),
        "rainfall_rolling_3d": min(1000.0, rolling_3d),
        "rainfall_rolling_7d": min(1500.0, rolling_7d),
        "rainfall_max_7d": min(500.0, max_7d),
        "dry_days_7d": dry_days,
        "consecutive_rainy_days": consecutive_rainy,
        "rainfall_percentile": float(np.clip(rainfall / 150.0, 0.0, 1.0)),
        "Mean_Elevation_m": static.get("Mean_Elevation_m", np.nan),
        "Mean_Slope_deg": static.get("Mean_Slope_deg", np.nan),
        "River_Density": static.get("River_Density", np.nan),
        "rainfall_change_1d": rain_change_1d,
        "is_heavy_rain": int(rainfall > 64.5),
        "sustained_heavy_rain": int(rolling_7d > 75.0),
        "monsoon_phase": monsoon_phase,
        "district_encoded": district_encoded,
        "temperature_c": temperature,
        "temperature_c_lag_1d": temp_lag_1d,
        "temperature_c_rolling_3d": temp_3d,
        "temperature_c_rolling_7d": temp_7d,
        "humidity_pct": humidity,
        "humidity_pct_lag_1d": hum_lag_1d,
        "humidity_pct_rolling_3d": hum_3d,
        "humidity_pct_rolling_7d": hum_7d,
        "soil_moisture_pct": soil_moisture_fraction,
        "soil_moisture_pct_lag_1d": soil_lag_1d,
        "soil_moisture_pct_rolling_3d": soil_3d,
        "soil_moisture_pct_rolling_7d": soil_7d,
        "river_discharge_m3s": discharge_val,
        "river_discharge_m3s_lag_1d": discharge_lag_1d,
        "river_discharge_m3s_rolling_3d": discharge_3d,
        "river_discharge_m3s_rolling_7d": discharge_7d,
    }
    if item.rainfall14d is not None:
        row["rainfall_14d_mm"] = float(item.rainfall14d)

    features: list[str] = helpers["features"]
    feature_set: frozenset[str] = helpers["feature_set"]
    approximated_in_model = [feat for feat in approximated if feat in feature_set]

    arr = np.empty((1, len(features)), dtype=np.float64)
    for idx, feat in enumerate(features):
        val = row.get(feat, np.nan)
        arr[0, idx] = float(val) if val is not None else np.nan

    scale_idx: np.ndarray = helpers["scale_idx"]
    if scale_idx.size > 0:
        arr[0, scale_idx] = (arr[0, scale_idx] - helpers["means"]) / helpers["scales"]

    frame = pd.DataFrame(arr, columns=features, copy=False)
    return frame, approximated_in_model, req_warnings


_ARTIFACT_HELPER_CACHE: dict[int, tuple[dict, dict]] = {}


def _artifact_fast_helpers(artifact: dict) -> dict:
    """Cache pre-normalised district map and numpy scaling vectors per loaded artifact instance."""
    key = id(artifact)
    cached = _ARTIFACT_HELPER_CACHE.get(key)
    if cached is not None and cached[0] is artifact:
        return cached[1]

    features = list(artifact["features"])
    feat_to_idx = {f: i for i, f in enumerate(features)}
    scale_cols = artifact.get("scale_columns", []) or []
    scale_idx = np.array([feat_to_idx[c] for c in scale_cols], dtype=np.intp)
    means = np.asarray(artifact.get("scale_means", []), dtype=np.float64)
    scales = np.asarray(artifact.get("scale_scales", []), dtype=np.float64)
    name_to_code = {
        normalize_district(str(name)): int(code)
        for code, name in artifact["district_mapping"].items()
    }
    helpers = {
        "features": features,
        "feature_set": frozenset(features),
        "scale_idx": scale_idx,
        "means": means,
        "scales": scales,
        "name_to_code": name_to_code,
    }
    if len(_ARTIFACT_HELPER_CACHE) > 8:
        _ARTIFACT_HELPER_CACHE.clear()
    _ARTIFACT_HELPER_CACHE[key] = (artifact, helpers)
    return helpers


@lru_cache(maxsize=1)
def _get_threadpool_controller() -> ThreadpoolController:
    return ThreadpoolController()


def _build_feature_row(item: PredictionRequest, artifact: dict) -> pd.DataFrame:
    """Backward-compatible wrapper returning only the scaled DataFrame."""
    frame, _, _ = _inspect_feature_row(item, artifact)
    return frame


def _run_model_inference_sync(
    item: PredictionRequest,
    model_path: Path,
) -> tuple[dict, float, list[str], list[str]]:
    """Synchronous CPU-bound feature scaling and tree ensemble inference executed via threadpool.

    Reuses a cached ``ThreadpoolController`` with ``limits=1`` so single-row tree
    inference avoids both OpenMP multi-core spinlocks and repeated Windows DLL scans.
    """
    artifact = load_artifact(model_path)
    frame, approximated_features, req_warnings = _inspect_feature_row(item, artifact)
    with _get_threadpool_controller().limit(limits=1):
        raw_prob = float(artifact["pipeline"].predict_proba(frame)[:, 1][0])
    return artifact, raw_prob, approximated_features, req_warnings


@router.post("/predict", response_model=PredictionResponse)
async def predict(item: PredictionRequest, request: Request):
    """Return flood risk prediction combining calibrated ML classification (0.45)
    with hydrological physical stress factors (0.55)."""
    _enforce_predict_rate_limit(request, "predict", PREDICT_MAX_REQUESTS)

    raw_model_prob: float | None = None
    ml_factor_out: float | None = None
    physical_factor = round(_compute_physical_factor(item), 4)
    approximated_features: list[str] = []
    month = int(item.month if item.month is not None else _current_timestamp().month)
    req_warnings: list[str] = [] if month in (5, 6, 7, 8, 9, 10) else ["off-season input"]
    is_mock = False

    try:
        artifact, raw_prob, approximated_features, req_warnings = await anyio.to_thread.run_sync(
            _run_model_inference_sync, item, MODEL_PATH
        )
        thresholds = artifact.get("risk_thresholds", DEFAULT_THRESHOLDS)
        raw_model_prob = raw_prob

        ml_factor = round(_compute_ml_factor(raw_prob, thresholds), 4)
        ml_factor_out = ml_factor

        blended_prob = float(
            np.clip(ML_BLEND_WEIGHT * ml_factor + PHYSICAL_BLEND_WEIGHT * physical_factor, 0.001, 0.99)
        )
        calibrated_score = round(blended_prob * 100.0, 2)

        artifact_status = str(artifact.get("status", "EXPERIMENTAL"))
        model_status = "EXPERIMENTAL" if "verified" in artifact_status.lower() else artifact_status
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
        blended_prob = _mock_probability(item)
        calibrated_score = round(blended_prob * 100.0, 2)
        model_status = "Fallback Mode (No Model Found)" if not model_exists else "Fallback Mode (Artifact Invalid)"
        thresholds = DEFAULT_THRESHOLDS
        approximated_features = ["mock_fallback"]
        is_mock = True

    flood_prob_pct = round(calibrated_score, 1)
    risk = _category(flood_prob_pct / 100.0, thresholds)
    input_quality = "complete" if len(approximated_features) == 0 and not is_mock else "approximated"

    return PredictionResponse(
        floodProbability=flood_prob_pct,
        riskCategory=risk,
        rawModelProbability=round(raw_model_prob * 100, 2) if raw_model_prob is not None else None,
        calibratedScore=calibrated_score,
        physicalFactor=physical_factor,
        mlFactor=ml_factor_out,
        inputQuality=input_quality,
        approximatedFeatures=approximated_features,
        warnings=req_warnings,
        confidence=None,
        recommendation=RECOMMENDATIONS[risk],
        protocolDirective=DIRECTIVES[risk],
        modelStatus=model_status,
        riskThresholds={k: round(v * 100, 2) for k, v in thresholds.items()},
        isMock=is_mock,
    )


LIVE_TELEMETRY_TTL_SECONDS = 300  # 5-minute per-district TTL cache
_TELEMETRY_HTTP_TRANSPORT: httpx.AsyncBaseTransport | None = None
_live_telemetry_cache: dict[str, tuple[float, dict]] = {}


def clear_live_telemetry_cache() -> None:
    """Clear per-district live telemetry cache and underlying weather/river caches (for tests)."""
    _live_telemetry_cache.clear()
    clear_weather_cache()
    clear_river_cache()


def _strict_float(value: object, field_name: str) -> float:
    if value is None or isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ValueError(f"Expected numeric value for '{field_name}', got {type(value).__name__}.")
    return float(value)


def _parse_live_telemetry_payloads(w_data: object, r_data: object) -> tuple[float, float, float, float, float, float]:
    """Validate Open-Meteo Weather and Flood JSON payloads, raising KeyError/ValueError on bad shapes."""
    if not isinstance(w_data, dict):
        raise ValueError("Weather upstream payload must be a JSON object.")
    if not isinstance(r_data, dict):
        raise ValueError("Flood upstream payload must be a JSON object.")

    if "current" not in w_data or "daily" not in w_data:
        raise KeyError("Weather payload missing required 'current' or 'daily' sections.")
    curr = w_data["current"]
    w_daily = w_data["daily"]
    if not isinstance(curr, dict) or not isinstance(w_daily, dict):
        raise ValueError("Weather 'current' and 'daily' sections must be JSON objects.")

    daily_precip = w_daily.get("precipitation_sum")
    if not isinstance(daily_precip, list) or len(daily_precip) == 0:
        raise ValueError("Weather 'daily.precipitation_sum' must be a non-empty list.")
    today_rain = _strict_float(daily_precip[0], "daily.precipitation_sum[0]")
    tomorrow_rain = (
        _strict_float(daily_precip[1], "daily.precipitation_sum[1]")
        if len(daily_precip) > 1 and daily_precip[1] is not None
        else today_rain
    )

    temp = _strict_float(curr["temperature_2m"], "current.temperature_2m")
    hum = _strict_float(curr["relative_humidity_2m"], "current.relative_humidity_2m")

    hourly = w_data.get("hourly")
    if hourly is not None and not isinstance(hourly, dict):
        raise ValueError("Weather 'hourly' section must be a JSON object when present.")
    soil_hourly = (hourly or {}).get("soil_moisture_0_to_1cm")
    if soil_hourly is not None and not isinstance(soil_hourly, list):
        raise ValueError("Weather 'hourly.soil_moisture_0_to_1cm' must be a list.")
    soil_pct = (
        round(_strict_float(soil_hourly[0], "hourly.soil_moisture_0_to_1cm[0]") * 100.0, 1)
        if soil_hourly and soil_hourly[0] is not None
        else 45.0
    )

    if "daily" not in r_data:
        raise KeyError("Flood payload missing required 'daily' section.")
    r_daily = r_data["daily"]
    if not isinstance(r_daily, dict) or "river_discharge" not in r_daily:
        raise KeyError("Flood payload missing required 'daily.river_discharge' array.")
    daily_dis = r_daily["river_discharge"]
    if not isinstance(daily_dis, list) or len(daily_dis) == 0:
        raise ValueError("Flood 'daily.river_discharge' must be a non-empty list.")
    discharge = (
        round(_strict_float(daily_dis[0], "daily.river_discharge[0]"), 1)
        if daily_dis[0] is not None
        else 500.0
    )

    return today_rain, tomorrow_rain, discharge, temp, hum, soil_pct


@router.get("/predict/live/{district_id}")
async def get_district_live_telemetry(
    district_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Fetch real-time live weather, 24h precipitation forecast, river discharge, and soil moisture
    for a known Assam district with 5-minute TTL caching and explicit fallback reporting."""
    _enforce_predict_rate_limit(request, "predict_live", PREDICT_LIVE_MAX_REQUESTS)

    stmt = select(District).where(District.id == district_id)
    district = (await db.execute(stmt)).scalar_one_or_none()
    if district is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"District '{district_id}' not found.",
        )

    now = time.monotonic()
    cached = _live_telemetry_cache.get(district.id)
    if cached is not None and (now - cached[0]) < LIVE_TELEMETRY_TTL_SECONDS:
        return dict(cached[1])

    w_url = "https://api.open-meteo.com/v1/forecast"
    w_params = {
        "latitude": district.lat,
        "longitude": district.lng,
        "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code",
        "daily": "precipitation_sum",
        "hourly": "soil_moisture_0_to_1cm",
        "timezone": "Asia/Kolkata",
        "forecast_days": 2,
    }
    r_url = "https://flood-api.open-meteo.com/v1/flood"
    r_params = {
        "latitude": district.lat,
        "longitude": district.lng,
        "daily": "river_discharge",
        "forecast_days": 1,
    }

    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            headers={"User-Agent": "FloodPred/1.0"},
            transport=_TELEMETRY_HTTP_TRANSPORT,
        ) as client:
            w_resp, r_resp = await asyncio.gather(
                client.get(w_url, params=w_params),
                client.get(r_url, params=r_params),
            )
            w_resp.raise_for_status()
            r_resp.raise_for_status()
            w_data = w_resp.json()
            r_data = r_resp.json()

        today_rain, tomorrow_rain, discharge, temp, hum, soil_pct = _parse_live_telemetry_payloads(w_data, r_data)
        live_payload = {
            "district": district.id,
            "districtName": district.name,
            "rainfall": round(today_rain, 1),
            "forecastRainfall": round(tomorrow_rain, 1),
            "riverDischargeM3s": discharge,
            "riverLevel": discharge,
            "temperature": round(temp, 1),
            "humidity": round(hum, 1),
            "soilMoisture": soil_pct,
            "isLive": True,
            "reason": None,
            "source": "Open-Meteo Live Streams (Weather & Flood APIs)",
        }
        _live_telemetry_cache[district.id] = (time.monotonic(), live_payload)
        return dict(live_payload)
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        reason = f"{type(exc).__name__}: {exc}"
        logger.warning("Failed to fetch live telemetry for %s: %s", district.id, reason)
        return {
            "district": district.id,
            "districtName": district.name,
            "rainfall": 20.0,
            "forecastRainfall": 25.0,
            "riverDischargeM3s": 1200.0,
            "riverLevel": 1200.0,
            "temperature": 28.0,
            "humidity": 80.0,
            "soilMoisture": 45.0,
            "isLive": False,
            "reason": reason,
            "source": "Historical Seasonal Baseline",
        }
