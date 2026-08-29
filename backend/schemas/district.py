"""District response schemas — matches the shape in dummyData.js."""
from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, ConfigDict


class DistrictResponse(BaseModel):
    id: str
    name: str
    lat: float
    lng: float
    river: Optional[str] = None
    population: int
    elevation: float
    rainfall: float = 0.0
    waterLevel: float = 0.0
    risk: str = "safe"
    floodProbability: float = 0.0

    model_config = ConfigDict(from_attributes=True)



class DistrictDetailResponse(DistrictResponse):
    """Extended detail view for /districts/:id."""
    basin: Optional[str] = None
    shelters: list = []
    hospitals: list = []
    historicalEvents: list = []
