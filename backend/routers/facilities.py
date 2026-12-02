"""Shelter and Hospital endpoints."""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models.shelter import Shelter
from backend.models.hospital import Hospital
from backend.schemas.facility import ShelterResponse, HospitalResponse

router = APIRouter(tags=["Facilities"])
logger = logging.getLogger("routers.facilities")


@router.get("/shelters", response_model=list[ShelterResponse])
async def list_shelters(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(select(Shelter).order_by(Shelter.name))
        shelters = result.scalars().all()
    except SQLAlchemyError as exc:
        logger.exception("Database query failed in list_shelters: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        ) from exc
    return [
        ShelterResponse(name=s.name, capacity=s.capacity, distanceKm=s.distance_km or 0)
        for s in shelters
    ]


@router.get("/hospitals", response_model=list[HospitalResponse])
async def list_hospitals(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(select(Hospital).order_by(Hospital.name))
        hospitals = result.scalars().all()
    except SQLAlchemyError as exc:
        logger.exception("Database query failed in list_hospitals: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        ) from exc
    return [
        HospitalResponse(name=h.name, distanceKm=h.distance_km or 0, contact=h.contact)
        for h in hospitals
    ]
