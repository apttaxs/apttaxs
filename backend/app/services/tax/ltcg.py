"""장기보유특별공제 (backend.md §4.4)."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from app.schemas.enums import AssetType, ExemptionType
from app.services.tax.period import Periods
from app.services.tax.rounding import pct
from app.services.tax.rules import LtcgRate, SurchargeRule, TaxRules
from app.services.tax.types import TaxInput

ONE_HOUSE_MAX_RATE = Decimal("0.80")
_ZERO = Decimal(0)


@dataclass(frozen=True)
class LtcgDecision:
    rate: Decimal
    table: str | None  # GENERAL / ONE_HOUSE / None(배제)
    note: str


def lookup_rate(rows: Iterable[LtcgRate], years: int) -> Decimal:
    for row in rows:
        if row.contains(years):
            return row.rate
    return _ZERO


def decide_ltcg(
    inp: TaxInput,
    periods: Periods,
    exemption_type: ExemptionType,
    applied_surcharge: SurchargeRule | None,
    rules: TaxRules,
) -> LtcgDecision:
    s = rules.settings
    if periods.holding_years < s.ltcg_min_holding_years:
        return LtcgDecision(_ZERO, None, f"보유기간 {s.ltcg_min_holding_years}년 미만이라 공제하지 않습니다.")
    if inp.is_unregistered:
        return LtcgDecision(_ZERO, None, "미등기 양도는 장기보유특별공제를 적용하지 않습니다.")
    if inp.asset_type == AssetType.PRESALE_RIGHT:
        return LtcgDecision(_ZERO, None, "분양권은 장기보유특별공제 대상이 아닙니다.")
    if applied_surcharge is not None and applied_surcharge.exclude_ltcg_deduction:
        return LtcgDecision(_ZERO, None, "다주택 중과가 적용되어 장기보유특별공제를 배제합니다.")

    if (
        exemption_type == ExemptionType.ONE_HOUSE_HIGH_PRICE
        and periods.residence_years >= s.one_house_ltcg_min_residence_years
    ):
        holding = lookup_rate(rules.ltcg_rates.get("ONE_HOUSE_HOLDING", ()), periods.holding_years)
        residence_rows = rules.ltcg_rates.get("ONE_HOUSE_RESIDENCE", ())
        residence = lookup_rate(residence_rows, periods.residence_years)
        # 거주 2~3년 구간(8%)은 보유 3년 이상일 때만 (db.md §3.5)
        if periods.residence_years < 3 and periods.holding_years < 3:
            residence = _ZERO
        rate = min(holding + residence, ONE_HOUSE_MAX_RATE)
        return LtcgDecision(
            rate,
            "ONE_HOUSE",
            f"1세대1주택 공제표: 보유 {periods.holding_years}년 {pct(holding)} + "
            f"거주 {periods.residence_years}년 {pct(residence)} = {pct(rate)}",
        )

    rate = lookup_rate(rules.ltcg_rates.get("GENERAL", ()), periods.holding_years)
    return LtcgDecision(rate, "GENERAL", f"일반 공제표: 보유 {periods.holding_years}년 {pct(rate)}")
