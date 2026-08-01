"""Alert response schemas."""
from __future__ import annotations

from typing import Optional
from pydantic import BaseModel


class AlertResponse(BaseModel):
    id: int
    district: str
    level: str
    time: str
    expectedLevel: Optional[str] = None
    action: str

    class Config:
        from_attributes = True


class CreateAlertRequest(BaseModel):
    district_id: str
    level: str
    expected_level: Optional[str] = None
    action: str
