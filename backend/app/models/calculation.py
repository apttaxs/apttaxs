"""계산 이력 (db.md §3.8)."""

from sqlalchemy import ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._mixins import IntBool, TimestampMixin


class Calculation(TimestampMixin, Base):
    __tablename__ = "calculation"
    __table_args__ = (
        Index("ix_calculation_created", "created_at"),
        Index("ix_calculation_asset", "asset_type"),
        Index("ix_calculation_transfer", "transfer_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String, nullable=False)
    memo: Mapped[str | None] = mapped_column(String)
    asset_type: Mapped[str] = mapped_column(String, nullable=False)
    acquisition_date: Mapped[str] = mapped_column(String, nullable=False)
    transfer_date: Mapped[str] = mapped_column(String, nullable=False)
    transfer_price: Mapped[int] = mapped_column(Integer, nullable=False)
    is_tax_exempt: Mapped[bool] = mapped_column(IntBool, nullable=False, default=False)
    total_tax: Mapped[int] = mapped_column(Integer, nullable=False)
    rule_set_id: Mapped[int] = mapped_column(
        ForeignKey("tax_rule_set.id", ondelete="RESTRICT"), nullable=False
    )
    engine_version: Mapped[str] = mapped_column(String, nullable=False)
    input_json: Mapped[str] = mapped_column(String, nullable=False)
    result_json: Mapped[str] = mapped_column(String, nullable=False)
