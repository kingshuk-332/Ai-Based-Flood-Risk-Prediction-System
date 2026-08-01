"""Live weather endpoint."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models.reading import WaterLevelReading

router = APIRouter(tags=["Weather"])


@router.get("/weather/live")
async def live_weather(db: AsyncSession = Depends(get_db)):
    """Return current weather snapshot derived from latest station readings."""
    stmt = select(WaterLevelReading).order_by(WaterLevelReading.timestamp.desc()).limit(1)
    result = await db.execute(stmt)
    latest = result.scalar_one_or_none()

    rainfall = latest.rainfall_mm if latest and latest.rainfall_mm else 0

    if rainfall > 100:
        condition = "Heavy Rain"
    elif rainfall > 30:
        condition = "Moderate Rain"
    elif rainfall > 5:
        condition = "Light Rain"
    else:
        condition = "Clear"

    return {
        "temperature": 29,
        "humidity": 84,
        "windSpeed": 18,
        "pressure": 1002,
        "visibility": 4.2 if rainfall > 50 else 8.0,
        "condition": condition,
    }
