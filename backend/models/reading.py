"""Water level and rainfall reading — time-series sensor data."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class WaterLevelReading(Base):
    __tablename__ = "water_level_readings"
    __table_args__ = (
        Index("ix_water_level_readings_timestamp", "timestamp"),
        Index("ix_water_level_readings_station_id_timestamp", "station_id", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    station_id: Mapped[int] = mapped_column(Integer, ForeignKey("stations.id"), nullable=False, index=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    water_level_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    rainfall_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    trend: Mapped[str | None] = mapped_column(String(20), nullable=True)  # "rising" | "falling" | "steady"

    # Relationships
    station_rel = relationship("Station", back_populates="readings")
