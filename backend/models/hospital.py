"""Hospital / medical facility model."""
from __future__ import annotations

from sqlalchemy import Integer, String, Float, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class Hospital(Base):
    __tablename__ = "hospitals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    district_id: Mapped[str] = mapped_column(String(50), ForeignKey("districts.id"), nullable=False, index=True)
    contact: Mapped[str | None] = mapped_column(String(50), nullable=True)
    distance_km: Mapped[float] = mapped_column(Float, nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lng: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Relationships
    district_rel = relationship("District", back_populates="hospitals")
