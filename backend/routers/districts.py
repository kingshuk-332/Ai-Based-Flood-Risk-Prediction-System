"""District listing and detail endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models.district import District
from backend.models.reading import WaterLevelReading
from backend.models.station import Station
from backend.schemas.district import DistrictDetailResponse, DistrictResponse

router = APIRouter(tags=["Districts"])


def _compute_risk(rainfall: float, water_level: float) -> tuple[str, float]:
    """Derive risk category and flood probability from latest readings."""
    score = 0.004 * rainfall + 0.08 * water_level * 10  # Simple heuristic
    probability = min(99, max(1, round(score * 100)))
    if probability >= 80:
        risk = "extreme"
    elif probability >= 55:
        risk = "high"
    elif probability >= 30:
        risk = "moderate"
    else:
        risk = "safe"
    return risk, probability


async def _enrich_district(district: District, db: AsyncSession) -> dict:
    """Add latest rainfall/water level readings and computed risk to a district."""
    # Fetch latest reading across all stations in this district
    stmt = (
        select(WaterLevelReading)
        .join(Station)
        .where(Station.district_id == district.id)
        .order_by(WaterLevelReading.timestamp.desc())
        .limit(1)
    )
    result = await db.execute(stmt)
    latest = result.scalar_one_or_none()

    rainfall = latest.rainfall_mm if latest and latest.rainfall_mm else 0.0
    water_level = latest.water_level_m if latest and latest.water_level_m else 0.0
    risk, probability = _compute_risk(rainfall, water_level)

    return {
        "id": district.id,
        "name": district.name,
        "lat": district.lat,
        "lng": district.lng,
        "river": district.river,
        "population": district.population,
        "elevation": district.elevation,
        "rainfall": round(rainfall, 1),
        "waterLevel": round(water_level, 1),
        "risk": risk,
        "floodProbability": probability,
    }


@router.get("/districts", response_model=list[DistrictResponse])
async def list_districts(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(District).order_by(District.name))
    districts = result.scalars().all()
    return [await _enrich_district(d, db) for d in districts]


@router.get("/districts/{district_id}", response_model=DistrictDetailResponse)
async def get_district(district_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(District).where(District.id == district_id))
    district = result.scalar_one_or_none()
    if not district:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="District not found")

    base = await _enrich_district(district, db)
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
