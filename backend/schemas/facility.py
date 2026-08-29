"""Shelter and Hospital response schemas."""
from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, ConfigDict


class ShelterResponse(BaseModel):
    name: str
    capacity: int
    distanceKm: float

    model_config = ConfigDict(from_attributes=True)


class HospitalResponse(BaseModel):
    name: str
    distanceKm: float
    contact: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

