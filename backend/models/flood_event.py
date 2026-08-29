"""Historical flood event model."""
from __future__ import annotations

from sqlalchemy import Integer, String, Float, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class FloodEvent(Base):
    __tablename__ = "flood_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = mapped_column(String(50), ForeignKey("districts.id"), nullable=False, index=True)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    month: Mapped[str] = mapped_column(String(10), nullable=False)  # e.g. "Jul"
    affected_population: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    economic_loss_cr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)  # in crores INR

    # Relationships
    district_rel = relationship("District", back_populates="flood_events")
