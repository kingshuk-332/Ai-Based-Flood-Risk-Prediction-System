"""Emergency alert endpoints.

Alerts are generated live from the current risk of each district (real
CWC gauge readings + live Open-Meteo river discharge, re-evaluated on
every request) rather than served from a static seeded table — so they
reflect right-now conditions and change as new readings come in.

Admin-created manual alerts (via POST) are layered on top of the live
ones, for cases needing a human-written advisory beyond the automatic
per-district one.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth import require_admin
from backend.database import get_db
from backend.models.alert import Alert
from backend.models.district import District
from backend.models.reading import WaterLevelReading
from backend.models.station import Station
from backend.risk import (
    READING_STALE_HOURS,
    advisory_for,
    classify,
    discharge_to_flood_ratio,
    station_ratio,
)
from backend.schemas.alert import AlertResponse, CreateAlertRequest
from backend.services.live_river import fetch_all_districts_river
from backend.services.live_weather import fetch_all_districts_weather

router = APIRouter(tags=["Alerts"])
logger = logging.getLogger("routers.alerts")


async def _safe_live_streams(district_dicts: list[dict]) -> tuple[dict, dict]:
    async def _w() -> dict:
        try:
            return await fetch_all_districts_weather(district_dicts)
        except (httpx.HTTPError, ValueError, KeyError, OSError) as exc:
            logger.warning("Live weather stream unavailable in alerts router: %s", exc)
            return {}

    async def _r() -> dict:
        try:
            return await fetch_all_districts_river(district_dicts)
        except (httpx.HTTPError, ValueError, KeyError, OSError) as exc:
            logger.warning("Live river stream unavailable in alerts router: %s", exc)
            return {}

    return await asyncio.gather(_w(), _r())


async def _live_alerts(db: AsyncSession) -> list[AlertResponse]:
    """One alert per district, computed from its latest real reading and live rainfall + discharge."""
    districts = (await db.execute(select(District).order_by(District.name))).scalars().all()

    district_dicts = [{"id": d.id, "name": d.name, "lat": d.lat, "lng": d.lng} for d in districts]

    # Fetch both live signals concurrently with isolated error handling
    live_weather, live_river = await _safe_live_streams(district_dicts)

    alerts: list[AlertResponse] = []
    for district in districts:
        stmt = (
            select(WaterLevelReading, Station)
            .join(Station)
            .where(Station.district_id == district.id)
            .order_by(WaterLevelReading.timestamp.desc())
            .limit(1)
        )
        row = (await db.execute(stmt)).first()
        if not row:
            continue
        reading, station = row

        # ── Rainfall ─────────────────────────────────────────────────
        live_rain = (live_weather.get(district.id) or {}).get("rainfall")
        rainfall = live_rain if live_rain is not None else (reading.rainfall_mm or 0.0)

        # ── River ratio (with staleness check) ───────────────────────
        water_level = reading.water_level_m or 0.0

        reading_age_hours = float("inf")
        if reading.timestamp:
            ts = reading.timestamp
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            reading_age_hours = (
                datetime.now(timezone.utc) - ts
            ).total_seconds() / 3600

        live_discharge = (live_river.get(district.id) or {}).get("discharge")

        if reading_age_hours <= READING_STALE_HOURS:
            ratio = station_ratio(water_level, station.danger_level_m, station.warning_level_m)
        elif live_discharge is not None:
            ratio = discharge_to_flood_ratio(live_discharge)
        else:
            raw_ratio = station_ratio(water_level, station.danger_level_m, station.warning_level_m)
            decay = max(0.5, 1.0 - 0.01 * (reading_age_hours / 24))
            ratio = raw_ratio * decay

        risk, _ = classify(ratio, rainfall)

        # Normalize display level
        if reading_age_hours <= READING_STALE_HOURS and water_level > 15.0:
            expected_level = f"{round(ratio * 5.0, 1):.1f} m"
        elif reading_age_hours <= READING_STALE_HOURS and reading.water_level_m is not None:
            expected_level = f"{water_level:.1f} m"
        else:
            expected_level = f"{round(ratio * 5.0, 1):.1f} m"

        alerts.append(
            AlertResponse(
                id=-(hash(district.id) % 1_000_000),  # synthetic, negative to avoid clashing with real Alert ids
                district=district.name,
                level=risk,
                time=datetime.now(timezone.utc).isoformat(),
                expectedLevel=expected_level,
                action=advisory_for(risk),
            )
        )

    # Most urgent first, most recent within a level second
    order = {"extreme": 0, "high": 1, "moderate": 2, "safe": 3}
    alerts.sort(key=lambda a: (order.get(a.level, 4), a.district), reverse=False)
    return alerts


@router.get("/alerts", response_model=list[AlertResponse])
async def list_alerts(db: AsyncSession = Depends(get_db)):
    try:
        live = await _live_alerts(db)
        manual_rows = (
            await db.execute(
                select(Alert, District.name)
                .join(District, Alert.district_id == District.id)
                .where(Alert.active)
                .order_by(Alert.created_at.desc())
            )
        ).all()
    except SQLAlchemyError as exc:
        logger.exception("Database query failed in list_alerts: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        ) from exc
    manual = [
        AlertResponse(
            id=alert.id,
            district=district_name,
            level=alert.level,
            time=alert.created_at.isoformat(),
            expectedLevel=alert.expected_level,
            action=alert.action,
        )
        for alert, district_name in manual_rows
    ]

    return manual + live


@router.post("/alerts", response_model=AlertResponse, status_code=status.HTTP_201_CREATED)
async def create_alert(
    body: CreateAlertRequest,
    db: AsyncSession = Depends(get_db),
    _admin=Depends(require_admin),
):
    # Verify district exists
    district = (await db.execute(select(District).where(District.id == body.district_id))).scalar_one_or_none()
    if not district:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="District not found")

    alert = Alert(
        district_id=body.district_id,
        level=body.level,
        expected_level=body.expected_level,
        action=body.action,
    )
    db.add(alert)
    await db.flush()
    await db.refresh(alert)

    return AlertResponse(
        id=alert.id,
        district=district.name,
        level=alert.level,
        time=alert.created_at.isoformat(),
        expectedLevel=alert.expected_level,
        action=alert.action,
    )
