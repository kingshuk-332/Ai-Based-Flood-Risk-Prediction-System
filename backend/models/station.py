"""CWC monitoring station model."""
from __future__ import annotations

from sqlalchemy import String, Float, Integer, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class Station(Base):
    __tablename__ = "stations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    district_id: Mapped[str] = mapped_column(String(50), ForeignKey("districts.id"), nullable=False, index=True)
    river: Mapped[str | None] = mapped_column(String(80), nullable=True)
    basin: Mapped[str | None] = mapped_column(String(80), nullable=True)
    division: Mapped[str | None] = mapped_column(String(150), nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    warning_level_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    danger_level_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    highest_flood_level_m: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Relationships
    district_rel = relationship("District", back_populates="stations")
    readings = relationship("WaterLevelReading", back_populates="station_rel", lazy="selectin")
