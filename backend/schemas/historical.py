"""Historical flood data response schemas."""
from __future__ import annotations

from pydantic import BaseModel


class FloodEventResponse(BaseModel):
    year: int
    month: str
    district: str
    affectedPopulation: int
    economicLoss: float

    class Config:
        from_attributes = True


class RainfallComparisonResponse(BaseModel):
    year: str
    rainfall: float
