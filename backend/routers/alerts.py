"""Emergency alert endpoints.

Alerts are generated live from the current risk of each district (real
CWC gauge readings, re-evaluated on every request) rather than served
from a static seeded table — so they reflect right-now conditions and
change as new readings come in, instead of always showing the same
handful of alerts from whenever the DB was seeded.

Admin-created manual alerts (via POST) are layered on top of the live
ones, for cases needing a human-written advisory beyond the automatic
per-district one.
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth import require_admin
from backend.database import get_db
from backend.models.alert import Alert
from backend.models.district import District
from backend.models.reading import WaterLevelReading
from backend.models.station import Station
from backend.risk import advisory_for, classify, station_ratio
from backend.schemas.alert import AlertResponse, CreateAlertRequest

router = APIRouter(tags=["Alerts"])


async def _live_alerts(db: AsyncSession) -> list[AlertResponse]:
    """One alert per district, computed from its latest real reading."""
    districts = (await db.execute(select(District).order_by(District.name))).scalars().all()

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

        rainfall = reading.rainfall_mm or 0.0
        water_level = reading.water_level_m or 0.0
        ratio = station_ratio(water_level, station.danger_level_m, station.warning_level_m)
        risk, _ = classify(ratio, rainfall)

        expected_level = f"{water_level:.1f} m" if reading.water_level_m is not None else None

        alerts.append(
            AlertResponse(
                id=-(hash(district.id) % 1_000_000),  # synthetic, negative to avoid clashing with real Alert ids
                district=district.name,
                level=risk,
                time=reading.timestamp.isoformat(),
                expectedLevel=expected_level,
                action=advisory_for(risk),
            )
        )

    # Most urgent first, most recent within a level second
    order = {"extreme": 0, "high": 1, "moderate": 2, "safe": 3}
    alerts.sort(key=lambda a: (order.get(a.level, 4), a.time), reverse=False)
    return alerts


@router.get("/alerts", response_model=list[AlertResponse])
async def list_alerts(db: AsyncSession = Depends(get_db)):
    live = await _live_alerts(db)

    # Manually created admin alerts, layered on top
    manual_rows = (
        await db.execute(
            select(Alert, District.name)
            .join(District, Alert.district_id == District.id)
            .where(Alert.active)
            .order_by(Alert.created_at.desc())
        )
    ).all()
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
