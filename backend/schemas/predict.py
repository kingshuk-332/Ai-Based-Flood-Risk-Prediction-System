"""ML prediction request/response schemas."""
from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field


class PredictionRequest(BaseModel):
    district: str
    rainfall: float = Field(ge=0, description="Current daily rainfall in mm")
    riverLevel: Optional[float] = Field(default=None, ge=0)
    humidity: Optional[float] = Field(default=None, ge=0, le=100)
    temperature: Optional[float] = None
    soilMoisture: Optional[float] = Field(default=None, ge=0, le=100)
    forecastRainfall: float = Field(ge=0, description="Forecast next 24h rainfall in mm")


class PredictionResponse(BaseModel):
    floodProbability: float
    riskCategory: str
    rawModelProbability: Optional[float] = None
    calibratedScore: Optional[float] = None
    confidence: Optional[float] = None
    recommendation: str
    protocolDirective: Optional[str] = None
    modelStatus: str = "mock_untrained"
    riskThresholds: Optional[dict] = None


class ModelStatusResponse(BaseModel):
    isAvailable: bool
    modelStatus: str
    algorithm: str
    modelVersion: str
    lastTrained: Optional[str] = None
    trainRows: Optional[int] = None
    splitStrategy: Optional[str] = None
    validationMetrics: Optional[dict] = None
    testMetrics: Optional[dict] = None
    riskThresholds: Optional[dict] = None
    note: Optional[str] = None

