"""Dashboard response schemas — overview, top metrics, charts."""
from __future__ import annotations

from typing import Any, List
from pydantic import BaseModel


class OverviewStats(BaseModel):
    districtsMonitored: int
    currentAlerts: int
    highRiskAreas: int
    predictionAccuracy: float


class MetricTrend(BaseModel):
    value: Any
    unit: str
    trend: List[float]
    status: str


class TopMetrics(BaseModel):
    currentRainfall: MetricTrend
    riverWaterLevel: MetricTrend
    floodProbability: MetricTrend
    weatherStatus: MetricTrend


class TrendPoint(BaseModel):
    day: str
    value: float


class ChartsResponse(BaseModel):
    rainfallTrend: list
    riverLevelTrend: list
    floodProbabilityTrend: list
    monthlyFloodHistory: list
