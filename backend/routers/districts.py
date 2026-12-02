"""District listing and detail endpoints."""
from __future__ import annotations

from datetime import datetime, timezone
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models.district import District
from backend.models.reading import WaterLevelReading
from backend.models.station import Station
from backend.schemas.district import DistrictDetailResponse, DistrictResponse

router = APIRouter(tags=["Districts"])
logger = logging.getLogger("routers.districts")


from backend.risk import (
    READING_STALE_HOURS,
    classify,
    discharge_to_flood_ratio,
    station_ratio,
)
from backend.services.live_river import fetch_all_districts_river
from backend.services.live_weather import fetch_all_districts_weather


async def _enrich_district(
    district: District,
    live_weather: dict,
    live_river: dict,
    db: AsyncSession,
) -> dict:
    """Add latest rainfall/water level readings and computed risk to a district.

    When the most recent DB reading is *stale* (older than
    ``READING_STALE_HOURS``), we prefer the live Open-Meteo Flood API
    river-discharge signal for the river-risk component — so the risk level
    actually changes day-to-day instead of being frozen on whatever the CWC
    snapshot said.
    """
    # Fetch latest reading (with its station, for danger/warning thresholds)
    stmt = (
        select(WaterLevelReading, Station)
        .join(Station)
        .where(Station.district_id == district.id)
        .order_by(WaterLevelReading.timestamp.desc())
        .limit(1)
    )
    result = await db.execute(stmt)
    row = result.first()
    latest, station = row if row else (None, None)

    # ── Live rainfall (from Open-Meteo weather API) ──────────────────────
    weather_info = live_weather.get(district.id) or {}
    live_rain = weather_info.get("rainfall")
    rainfall = (
        live_rain
        if live_rain is not None
        else (latest.rainfall_mm if latest and latest.rainfall_mm else 0.0)
    )

    # ── River-risk ratio ─────────────────────────────────────────────────
    water_level_raw = latest.water_level_m if latest and latest.water_level_m else 0.0
    danger_level = station.danger_level_m if station else None
    warning_level = station.warning_level_m if station else None

    # Determine if the DB reading is stale
    reading_age_hours = float("inf")
    if latest and latest.timestamp:
        ts = latest.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        reading_age_hours = (
            datetime.now(timezone.utc) - ts
        ).total_seconds() / 3600

    # Live river discharge from Open-Meteo Flood API
    river_info = live_river.get(district.id) or {}
    live_discharge = river_info.get("discharge")

    if reading_age_hours <= READING_STALE_HOURS:
        # Fresh DB reading — use the proven station_ratio approach
        ratio = station_ratio(water_level_raw, danger_level, warning_level)
    elif live_discharge is not None:
        # Stale DB reading — rely on live discharge instead
        ratio = discharge_to_flood_ratio(live_discharge)
    else:
        # No live discharge either — fall back to station_ratio with decay
        raw_ratio = station_ratio(water_level_raw, danger_level, warning_level)
        decay = max(0.5, 1.0 - 0.01 * (reading_age_hours / 24))
        ratio = raw_ratio * decay

    risk, probability = classify(ratio, rainfall)

    # ── Display water level ──────────────────────────────────────────────
    # Normalize to a human-friendly staff gauge height (roughly 0–10 m)
    if reading_age_hours <= READING_STALE_HOURS:
        # Fresh reading — use existing normalisation
        if water_level_raw > 15.0 and danger_level:
            display_water_level = round(ratio * 5.0, 1)
        elif water_level_raw > 0:
            display_water_level = round(water_level_raw, 1)
        else:
            display_water_level = round(ratio * 4.5, 1)
    else:
        # Stale / live-discharge mode — derive display level from ratio
        display_water_level = round(ratio * 5.0, 1)

    return {
        "id": district.id,
        "name": district.name,
        "lat": district.lat,
        "lng": district.lng,
        "river": district.river,
        "population": district.population,
        "elevation": district.elevation,
        "rainfall": round(rainfall, 1),
        "waterLevel": display_water_level,
        "risk": risk,
        "floodProbability": probability,
    }


@router.get("/districts", response_model=list[DistrictResponse])
async def list_districts(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(select(District).order_by(District.name))
        districts = result.scalars().all()
    except SQLAlchemyError as exc:
        logger.exception("Database query failed in list_districts: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        ) from exc

    district_dicts = [
        {"id": d.id, "name": d.name, "lat": d.lat, "lng": d.lng}
        for d in districts
    ]
    live_weather, live_river = await _fetch_live_signals(district_dicts)

    return [
        await _enrich_district(d, live_weather, live_river, db)
        for d in districts
    ]


async def _fetch_live_signals(district_dicts: list[dict]) -> tuple[dict, dict]:
    """Fetch live weather AND river discharge concurrently with specific error isolation."""
    import asyncio

    async def _safe_weather() -> dict:
        try:
            return await fetch_all_districts_weather(district_dicts)
        except (httpx.HTTPError, ValueError, KeyError, OSError) as exc:
            logger.warning("Live weather stream unavailable in districts router: %s", exc)
            return {}

    async def _safe_river() -> dict:
        try:
            return await fetch_all_districts_river(district_dicts)
        except (httpx.HTTPError, ValueError, KeyError, OSError) as exc:
            logger.warning("Live river stream unavailable in districts router: %s", exc)
            return {}

    live_weather, live_river = await asyncio.gather(_safe_weather(), _safe_river())
    return live_weather, live_river


@router.get("/districts/{district_id}", response_model=DistrictDetailResponse)
async def get_district(district_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(District).where(District.id == district_id))
    district = result.scalar_one_or_none()
    if not district:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="District not found")

    live_weather, live_river = await _fetch_live_signals([{"id": district.id, "name": district.name, "lat": district.lat, "lng": district.lng}])
    base = await _enrich_district(district, live_weather, live_river, db)
    base["basin"] = district.basin
    base["shelters"] = [
        {"name": s.name, "capacity": s.capacity, "distanceKm": s.distance_km or 0}
        for s in district.shelters
    ]
    base["hospitals"] = [
        {"name": h.name, "distanceKm": h.distance_km or 0, "contact": h.contact}
        for h in district.hospitals
    ]
    base["historicalEvents"] = [
        {
            "year": e.year, "month": e.month, "district": district.name,
            "affectedPopulation": e.affected_population, "economicLoss": e.economic_loss_cr,
        }
        for e in district.flood_events
    ]
    return base
