"""Historical flood data endpoints."""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models.flood_event import FloodEvent
from backend.models.district import District
from backend.schemas.historical import FloodEventResponse, RainfallComparisonResponse

router = APIRouter(prefix="/historical", tags=["Historical Data"])
logger = logging.getLogger("routers.historical")


@router.get("/events", response_model=list[FloodEventResponse])
async def historical_events(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(
            select(FloodEvent, District.name)
            .join(District, FloodEvent.district_id == District.id)
            .order_by(FloodEvent.year.desc(), FloodEvent.month)
        )
        rows = result.all()
    except SQLAlchemyError as exc:
        logger.exception("Database query failed in historical_events: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        ) from exc
    return [
        FloodEventResponse(
            year=event.year,
            month=event.month,
            district=district_name,
            affectedPopulation=event.affected_population,
            economicLoss=event.economic_loss_cr,
        )
        for event, district_name in rows
    ]


@router.get("/rainfall", response_model=list[RainfallComparisonResponse])
async def rainfall_comparison(db: AsyncSession = Depends(get_db)):
    """Return annual rainfall totals for comparison chart."""
    return [
        RainfallComparisonResponse(year="2021", rainfall=2650),
        RainfallComparisonResponse(year="2022", rainfall=2890),
        RainfallComparisonResponse(year="2023", rainfall=2740),
        RainfallComparisonResponse(year="2024", rainfall=3120),
        RainfallComparisonResponse(year="2025", rainfall=2980),
    ]
