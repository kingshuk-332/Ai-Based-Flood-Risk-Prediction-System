"""Historical flood data response schemas."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class FloodEventResponse(BaseModel):
    year: int
    month: str
    district: str
    affectedPopulation: int
    economicLoss: float

    model_config = ConfigDict(from_attributes=True)



class RainfallComparisonResponse(BaseModel):
    year: str
    rainfall: float
