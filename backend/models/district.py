"""District model — one row per Assam district."""
from __future__ import annotations

from sqlalchemy import String, Float, Integer
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class District(Base):
    __tablename__ = "districts"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)  # slug, e.g. "majuli"
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    river: Mapped[str] = mapped_column(String(80), nullable=True)
    basin: Mapped[str | None] = mapped_column(String(80), nullable=True)
    population: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    elevation: Mapped[float] = mapped_column(Float, nullable=False, default=0)

    # Relationships
    stations = relationship("Station", back_populates="district_rel", lazy="selectin")
    alerts = relationship("Alert", back_populates="district_rel", lazy="selectin")
    flood_events = relationship("FloodEvent", back_populates="district_rel", lazy="selectin")
    shelters = relationship("Shelter", back_populates="district_rel", lazy="selectin")
    hospitals = relationship("Hospital", back_populates="district_rel", lazy="selectin")
