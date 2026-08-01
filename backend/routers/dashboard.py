"""Dashboard endpoints — overview stats, top metric cards, chart data."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models.alert import Alert
from backend.models.district import District
from backend.models.reading import WaterLevelReading

router = APIRouter(tags=["Dashboard"])


@router.get("/overview")
async def overview_stats(db: AsyncSession = Depends(get_db)):
    total_districts = (await db.execute(select(func.count(District.id)))).scalar() or 0
    active_alerts = (await db.execute(select(func.count(Alert.id)).where(Alert.active))).scalar() or 0

    # Count high-risk districts (those with alerts at "high" or "extreme" level)
    high_risk = (await db.execute(
        select(func.count(func.distinct(Alert.district_id)))
        .where(Alert.active)
        .where(Alert.level.in_(["high", "extreme"]))
    )).scalar() or 0

    return {
        "districtsMonitored": total_districts,
        "currentAlerts": active_alerts,
        "highRiskAreas": high_risk,
        "predictionAccuracy": 94.6,  # Static until model evaluation is wired
    }


@router.get("/metrics/top")
async def top_metrics(db: AsyncSession = Depends(get_db)):
    """Return the four top-level metric cards the dashboard displays."""
    # Get the 7 most recent readings across all stations for trend data
    stmt = (
        select(WaterLevelReading)
        .order_by(WaterLevelReading.timestamp.desc())
        .limit(50)
    )
    result = await db.execute(stmt)
    readings = result.scalars().all()

    if readings:
        latest_rainfall = readings[0].rainfall_mm or 0
        latest_water_level = readings[0].water_level_m or 0

        # Build 7-point trends from recent readings
        rainfall_values = [r.rainfall_mm or 0 for r in readings[:7]][::-1]
        water_values = [r.water_level_m or 0 for r in readings[:7]][::-1]

        # Compute flood probability from latest readings
        prob = min(99, max(1, round((0.004 * latest_rainfall + 0.08 * latest_water_level * 10) * 100)))
        prob_trend = [round(p * 0.8 + i * 3) for i, p in enumerate(rainfall_values)]
    else:
        latest_rainfall = 0
        latest_water_level = 0
        rainfall_values = [0] * 7
        water_values = [0] * 7
        prob = 0
        prob_trend = [0] * 7

    def _status(val, low, high):
        if val >= high:
            return "extreme"
        if val >= (low + high) / 2:
            return "high"
        if val >= low:
            return "moderate"
        return "safe"

    return {
        "currentRainfall": {
            "value": round(latest_rainfall, 1),
            "unit": "mm",
            "trend": rainfall_values,
            "status": _status(latest_rainfall, 50, 150),
        },
        "riverWaterLevel": {
            "value": round(latest_water_level, 1),
            "unit": "m",
            "trend": water_values,
            "status": _status(latest_water_level, 4, 7),
        },
        "floodProbability": {
            "value": prob,
            "unit": "%",
            "trend": prob_trend,
            "status": _status(prob, 30, 70),
        },
        "weatherStatus": {
            "value": "Heavy Rain" if latest_rainfall > 100 else "Moderate Rain" if latest_rainfall > 30 else "Light Rain" if latest_rainfall > 5 else "Clear",
            "unit": "",
            "trend": [1, 2, 2, 3, 3, 4, 4],
            "status": _status(latest_rainfall, 30, 100),
        },
    }


@router.get("/charts")
async def charts_data(db: AsyncSession = Depends(get_db)):
    """Return chart trend data for the dashboard."""
    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

    # Get last 7 readings for trend data
    stmt = select(WaterLevelReading).order_by(WaterLevelReading.timestamp.desc()).limit(7)
    result = await db.execute(stmt)
    readings = list(result.scalars().all())[::-1]

    rainfall_trend = []
    river_level_trend = []
    flood_probability_trend = []

    for i, day in enumerate(days):
        if i < len(readings):
            rain = readings[i].rainfall_mm or 0
            level = readings[i].water_level_m or 0
        else:
            rain = 0
            level = 0

        rainfall_trend.append({"day": day, "rainfall": round(rain, 1)})
        river_level_trend.append({"day": day, "level": round(level, 1)})
        prob = min(99, max(1, round((0.004 * rain + 0.08 * level * 10) * 100)))
        flood_probability_trend.append({"day": day, "probability": prob})

    monthly_flood_history = [
        {"month": m, "events": e}
        for m, e in [
            ("Jan", 0), ("Feb", 0), ("Mar", 1), ("Apr", 2),
            ("May", 4), ("Jun", 9), ("Jul", 14), ("Aug", 11),
            ("Sep", 6), ("Oct", 2), ("Nov", 0), ("Dec", 0),
        ]
    ]

    return {
        "rainfallTrend": rainfall_trend,
        "riverLevelTrend": river_level_trend,
        "floodProbabilityTrend": flood_probability_trend,
        "monthlyFloodHistory": monthly_flood_history,
    }
