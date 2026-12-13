"""세법 규칙 테이블 (db.md §3.1 ~ §3.6). 비율은 TEXT(Decimal 문자열)로 저장합니다."""

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._mixins import IntBool, TimestampMixin

_FK = "tax_rule_set.id"


class TaxRuleSet(TimestampMixin, Base):
    __tablename__ = "tax_rule_set"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    effective_from: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    effective_to: Mapped[str | None] = mapped_column(String)
    description: Mapped[str | None] = mapped_column(String)
    source_url: Mapped[str | None] = mapped_column(String)

    brackets: Mapped[list["TaxRateBracket"]] = relationship(
        cascade="all, delete-orphan", order_by="TaxRateBracket.sort_order"
    )
    short_term_rates: Mapped[list["ShortTermRate"]] = relationship(cascade="all, delete-orphan")
    surcharges: Mapped[list["SurchargeRule"]] = relationship(cascade="all, delete-orphan")
    ltcg_rates: Mapped[list["LtcgDeductionRate"]] = relationship(cascade="all, delete-orphan")
    settings: Mapped[list["TaxSetting"]] = relationship(cascade="all, delete-orphan")


class TaxRateBracket(Base):
    __tablename__ = "tax_rate_bracket"
    __table_args__ = (UniqueConstraint("rule_set_id", "sort_order"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rule_set_id: Mapped[int] = mapped_column(ForeignKey(_FK, ondelete="CASCADE"), nullable=False)
    lower_bound: Mapped[int] = mapped_column(Integer, nullable=False)
    upper_bound: Mapped[int | None] = mapped_column(Integer)
    rate: Mapped[str] = mapped_column(String, nullable=False)
    progressive_deduction: Mapped[int] = mapped_column(Integer, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)


class ShortTermRate(Base):
    __tablename__ = "short_term_rate"
    __table_args__ = (
        CheckConstraint("asset_group IN ('HOUSING','PRESALE_RIGHT','GENERAL')"),
        Index("ix_short_term_rate_group", "rule_set_id", "asset_group"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rule_set_id: Mapped[int] = mapped_column(ForeignKey(_FK, ondelete="CASCADE"), nullable=False)
    asset_group: Mapped[str] = mapped_column(String, nullable=False)
    min_months: Mapped[int] = mapped_column(Integer, nullable=False)
    max_months: Mapped[int | None] = mapped_column(Integer)
    rate: Mapped[str] = mapped_column(String, nullable=False)


class SurchargeRule(Base):
    __tablename__ = "surcharge_rule"
    __table_args__ = (
        CheckConstraint("code IN ('MULTI_HOUSE_2','MULTI_HOUSE_3','NON_BUSINESS_LAND')"),
        UniqueConstraint("rule_set_id", "code"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rule_set_id: Mapped[int] = mapped_column(ForeignKey(_FK, ondelete="CASCADE"), nullable=False)
    code: Mapped[str] = mapped_column(String, nullable=False)
    additional_rate: Mapped[str] = mapped_column(String, nullable=False)
    requires_regulated_area: Mapped[bool] = mapped_column(IntBool, nullable=False, default=False)
    exclude_ltcg_deduction: Mapped[bool] = mapped_column(IntBool, nullable=False, default=False)
    suspended_from: Mapped[str | None] = mapped_column(String)
    suspended_to: Mapped[str | None] = mapped_column(String)
    note: Mapped[str | None] = mapped_column(String)


class LtcgDeductionRate(Base):
    __tablename__ = "ltcg_deduction_rate"
    __table_args__ = (
        CheckConstraint("table_type IN ('GENERAL','ONE_HOUSE_HOLDING','ONE_HOUSE_RESIDENCE')"),
        Index("ix_ltcg_type", "rule_set_id", "table_type"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rule_set_id: Mapped[int] = mapped_column(ForeignKey(_FK, ondelete="CASCADE"), nullable=False)
    table_type: Mapped[str] = mapped_column(String, nullable=False)
    min_years: Mapped[int] = mapped_column(Integer, nullable=False)
    max_years: Mapped[int | None] = mapped_column(Integer)
    rate: Mapped[str] = mapped_column(String, nullable=False)


class TaxSetting(Base):
    __tablename__ = "tax_setting"
    __table_args__ = (
        CheckConstraint("value_type IN ('INT','DECIMAL','DATE','BOOL')"),
        UniqueConstraint("rule_set_id", "key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rule_set_id: Mapped[int] = mapped_column(ForeignKey(_FK, ondelete="CASCADE"), nullable=False)
    key: Mapped[str] = mapped_column(String, nullable=False)
    value: Mapped[str] = mapped_column(String, nullable=False)
    value_type: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str | None] = mapped_column(String)
