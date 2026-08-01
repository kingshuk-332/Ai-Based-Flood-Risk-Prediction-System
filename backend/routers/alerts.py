"""Emergency alert endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth import require_admin
from backend.database import get_db
from backend.models.alert import Alert
from backend.models.district import District
from backend.schemas.alert import AlertResponse, CreateAlertRequest

router = APIRouter(tags=["Alerts"])


@router.get("/alerts", response_model=list[AlertResponse])
async def list_alerts(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Alert, District.name)
        .join(District, Alert.district_id == District.id)
        .where(Alert.active)
        .order_by(Alert.created_at.desc())
    )
    rows = result.all()
    return [
        AlertResponse(
            id=alert.id,
            district=district_name,
            level=alert.level,
            time=alert.created_at.isoformat(),
            expectedLevel=alert.expected_level,
            action=alert.action,
        )
        for alert, district_name in rows
    ]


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
