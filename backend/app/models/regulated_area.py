"""조정대상지역 (db.md §3.7)."""

from sqlalchemy import Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class RegulatedArea(Base):
    __tablename__ = "regulated_area"
    __table_args__ = (
        Index("ix_regulated_area_region", "sido", "sigungu"),
        Index("ix_regulated_area_date", "designated_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sido: Mapped[str] = mapped_column(String, nullable=False)
    sigungu: Mapped[str] = mapped_column(String, nullable=False)
    eupmyeondong: Mapped[str | None] = mapped_column(String)
    designated_date: Mapped[str] = mapped_column(String, nullable=False)
    released_date: Mapped[str | None] = mapped_column(String)
    note: Mapped[str | None] = mapped_column(String)
