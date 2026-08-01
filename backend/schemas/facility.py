"""Shelter and Hospital response schemas."""
from __future__ import annotations

from typing import Optional
from pydantic import BaseModel


class ShelterResponse(BaseModel):
    name: str
    capacity: int
    distanceKm: float

    class Config:
        from_attributes = True


class HospitalResponse(BaseModel):
    name: str
    distanceKm: float
    contact: Optional[str] = None

    class Config:
        from_attributes = True
