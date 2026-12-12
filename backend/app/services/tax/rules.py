"""세법 규칙 데이터 그릇 (backend.md §4.6). DB 값을 타입 변환해서 담기만 합니다."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from app.schemas.enums import AssetType

# 단기세율 조회용 자산 그룹 (backend.md §2)
ASSET_GROUP: dict[AssetType, str] = {
    AssetType.HOUSE: "HOUSING",
    AssetType.OCCUPANCY_RIGHT: "HOUSING",
    AssetType.PRESALE_RIGHT: "PRESALE_RIGHT",
    AssetType.LAND: "GENERAL",
    AssetType.BUILDING: "GENERAL",
}


@dataclass(frozen=True)
class Bracket:
    lower_bound: int
    upper_bound: int | None
    rate: Decimal
    progressive_deduction: int

    def contains(self, base: int) -> bool:
        """구간 판정: lower < 과세표준 <= upper (db.md §3.2)."""
        return self.lower_bound < base and (self.upper_bound is None or base <= self.upper_bound)


@dataclass(frozen=True)
class ShortTermRate:
    asset_group: str
    min_months: int
    max_months: int | None
    rate: Decimal

    def contains(self, months: int) -> bool:
        return self.min_months <= months and (self.max_months is None or months < self.max_months)


@dataclass(frozen=True)
class SurchargeRule:
    code: str
    additional_rate: Decimal
    requires_regulated_area: bool
    exclude_ltcg_deduction: bool
    suspended_from: date | None = None
    suspended_to: date | None = None

    def is_suspended(self, on: date) -> bool:
        """한시 배제 기간(양 끝 포함) 안이면 True. 둘 다 없으면 배제 없음."""
        if self.suspended_from is None and self.suspended_to is None:
            return False
        after_start = self.suspended_from is None or self.suspended_from <= on
        before_end = self.suspended_to is None or on <= self.suspended_to
        return after_start and before_end


@dataclass(frozen=True)
class LtcgRate:
    min_years: int
    max_years: int | None
    rate: Decimal

    def contains(self, years: int) -> bool:
        return self.min_years <= years and (self.max_years is None or years < self.max_years)


@dataclass(frozen=True)
class Settings:
    high_price_threshold: int
    basic_deduction: int
    local_tax_rate: Decimal
    unregistered_rate: Decimal
    one_house_min_holding_years: int
    one_house_min_residence_years: int
    residence_requirement_from: date
    one_house_ltcg_min_residence_years: int
    temp_two_house_disposal_years: int
    temp_two_house_min_gap_years: int
    ltcg_min_holding_years: int


def parse_setting_value(value: str, value_type: str) -> int | Decimal | date | bool:
    if value_type == "INT":
        return int(value)
    if value_type == "DECIMAL":
        return Decimal(value)
    if value_type == "DATE":
        return date.fromisoformat(value)
    if value_type == "BOOL":
        return value.strip().lower() in ("1", "true", "y", "yes")
    raise ValueError(f"알 수 없는 value_type: {value_type}")


def parse_settings(raw: Mapping[str, tuple[str, str]]) -> Settings:
    """{KEY: (value, value_type)} → Settings. 필수 키가 빠지면 KeyError."""
    v = {k.lower(): parse_setting_value(val, vt) for k, (val, vt) in raw.items()}
    fields = Settings.__dataclass_fields__
    missing = [k.upper() for k in fields if k not in v]
    if missing:
        raise KeyError(f"tax_setting 필수 키 누락: {', '.join(missing)}")
    return Settings(**{k: v[k] for k in fields})  # type: ignore[arg-type]


@dataclass(frozen=True)
class TaxRules:
    rule_set_id: int
    rule_set_name: str
    effective_from: date
    brackets: tuple[Bracket, ...]
    short_term_rates: tuple[ShortTermRate, ...]
    surcharges: Mapping[str, SurchargeRule]
    ltcg_rates: Mapping[str, tuple[LtcgRate, ...]]
    settings: Settings
