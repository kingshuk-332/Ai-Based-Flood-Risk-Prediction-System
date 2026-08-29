"""Emergency alert model."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = mapped_column(String(50), ForeignKey("districts.id"), nullable=False, index=True)
    level: Mapped[str] = mapped_column(String(20), nullable=False)  # safe | moderate | high | extreme
    expected_level: Mapped[str | None] = mapped_column(String(20), nullable=True)  # e.g. "9.4 m"
    action: Mapped[str] = mapped_column(String(500), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    district_rel = relationship("District", back_populates="alerts")
