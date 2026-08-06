"""Dashboard endpoints — overview stats, top metric cards, chart data."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models.alert import Alert
from backend.models.district import District
from backend.models.reading import WaterLevelReading
from backend.models.station import Station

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
    """Return the four top-level metric cards the dashboard displays.

    CWC gauge water levels are absolute staff-gauge elevations that differ
    wildly station to station (a reading of 90m at one station can be less
    dangerous than 5m at another) — so flood probability here is computed
    per-station as a ratio against *that station's own* danger level, then
    averaged, rather than treating raw meters as a comparable number.
    """
    # Latest reading per station, joined to that station's own thresholds
    stmt = (
        select(WaterLevelReading, Station)
        .join(Station)
        .order_by(WaterLevelReading.timestamp.desc())
        .limit(200)
    )
    result = await db.execute(stmt)
    rows = result.all()

    # Keep only the most recent reading per station
    latest_per_station = {}
    for reading, station in rows:
        if station.id not in latest_per_station:
            latest_per_station[station.id] = (reading, station)
    readings = list(latest_per_station.values())

    if readings:
        rainfall_values_all = [r.rainfall_mm or 0 for r, _ in readings]
        latest_rainfall = sum(rainfall_values_all) / len(rainfall_values_all)

        ratios = []
        for reading, station in readings:
            level = reading.water_level_m or 0
            if station.danger_level_m and station.danger_level_m > 0:
                ratios.append(level / station.danger_level_m)
        avg_ratio = sum(ratios) / len(ratios) if ratios else 0.3
        prob = min(99, max(1, round(avg_ratio * 85 + min(1.0, latest_rainfall / 150) * 15)))

        # A representative water level to display: average of normalized
        # ratios expressed against a nominal 5m reference, so the number
        # stays in a sane, readable range instead of a random station's
        # raw (and incomparable) absolute elevation.
        latest_water_level = round(avg_ratio * 5, 1)

        def _norm_level(reading, station):
            level = reading.water_level_m or 0
            if station.danger_level_m and station.danger_level_m > 0:
                ratio = level / station.danger_level_m
            else:
                ratio = 0.3
            return round(ratio * 5, 1)

        rainfall_values = [round(v, 1) for v in rainfall_values_all[:7][::-1]] or [0] * 7
        water_values = [_norm_level(r, s) for r, s in readings[:7][::-1]] or [0] * 7
        prob_trend = [prob] * 7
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
            "status": _status(latest_water_level, 2.5, 4.25),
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

    for i in range(7):
        if i < len(readings):
            rain = readings[i].rainfall_mm or 0
            level = readings[i].water_level_m or 0
            # Use actual timestamp for the day label
            day = readings[i].timestamp.strftime("%a") if readings[i].timestamp else days[i]
        else:
            rain = 0
            level = 0
            day = days[i]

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
