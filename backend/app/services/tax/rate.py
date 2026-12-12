"""중과 판정과 세율 비교과세 (backend.md §4.5)."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from app.schemas.enums import AssetType, RateType
from app.services.tax.rounding import mul_rate, pct, won
from app.services.tax.rules import ASSET_GROUP, Bracket, SurchargeRule, TaxRules
from app.services.tax.types import RateCandidate, TaxInput

SUSPENDED_WARNING = "다주택자 중과 한시 배제 기간이라 기본세율을 적용했습니다."
_HOUSING = (AssetType.HOUSE, AssetType.OCCUPANCY_RIGHT)


@dataclass(frozen=True)
class SurchargeDecision:
    rule: SurchargeRule | None  # 실제로 적용할 중과 규칙
    warnings: tuple[str, ...]


def decide_surcharge(inp: TaxInput, exemption_eligible: bool, rules: TaxRules) -> SurchargeDecision:
    code: str | None = None
    if inp.asset_type in _HOUSING and not exemption_eligible and not inp.surcharge_excluded:
        if inp.house_count == 2:
            code = "MULTI_HOUSE_2"
        elif inp.house_count >= 3:
            code = "MULTI_HOUSE_3"
    elif inp.asset_type == AssetType.LAND and inp.is_non_business_land:
        code = "NON_BUSINESS_LAND"

    rule = rules.surcharges.get(code) if code else None
    if rule is None:
        return SurchargeDecision(None, ())
    if rule.requires_regulated_area and not inp.is_regulated_at_transfer:
        return SurchargeDecision(None, ())
    if rule.is_suspended(inp.transfer_date):
        warning = (
            SUSPENDED_WARNING
            if code != "NON_BUSINESS_LAND"
            else "중과 한시 배제 기간이라 기본세율을 적용했습니다."
        )
        return SurchargeDecision(None, (warning,))
    return SurchargeDecision(rule, ())


def find_bracket(brackets: tuple[Bracket, ...], base: int) -> Bracket:
    for b in brackets:
        if b.contains(base):
            return b
    return brackets[0]  # 과세표준 0 이하


def progressive_tax(base: int, bracket: Bracket, additional_rate: Decimal = Decimal(0)) -> int:
    if base <= 0:
        return 0
    return max(mul_rate(base, bracket.rate + additional_rate) - bracket.progressive_deduction, 0)


@dataclass(frozen=True)
class RateOutcome:
    tax: int
    rate_type: RateType
    label: str  # 요약용 상세 라벨
    candidates: tuple[RateCandidate, ...]


def decide_rate(
    inp: TaxInput, tax_base: int, rate_holding_months: int, surcharge: SurchargeRule | None, rules: TaxRules
) -> RateOutcome:
    s = rules.settings
    if inp.is_unregistered:
        tax = mul_rate(max(tax_base, 0), s.unregistered_rate)
        label = f"미등기 세율 {pct(s.unregistered_rate)}"
        cand = RateCandidate(RateType.UNREGISTERED, label, tax, True)
        return RateOutcome(tax, RateType.UNREGISTERED, label, (cand,))

    bracket = find_bracket(rules.brackets, tax_base)
    deduction_note = f"누진공제 {won(bracket.progressive_deduction)}원"
    # (후보, 요약 라벨)
    options: list[tuple[RateCandidate, str]] = []

    if surcharge is None:
        label = f"기본세율 {pct(bracket.rate)}"
        options.append(
            (
                RateCandidate(RateType.PROGRESSIVE, label, progressive_tax(tax_base, bracket)),
                f"{label} ({deduction_note})",
            )
        )
    else:
        add = surcharge.additional_rate
        label = f"기본세율 {pct(bracket.rate)} + 중과 {pct(add)}p"
        options.append(
            (
                RateCandidate(RateType.PROGRESSIVE_SURCHARGE, label, progressive_tax(tax_base, bracket, add)),
                f"{label} ({deduction_note})",
            )
        )

    group = ASSET_GROUP[inp.asset_type]
    for st in rules.short_term_rates:
        if st.asset_group == group and st.contains(rate_holding_months):
            label = f"단기보유 세율 {pct(st.rate)}"
            tax = mul_rate(max(tax_base, 0), st.rate)
            options.append((RateCandidate(RateType.SHORT_TERM, label, tax), label))
            break

    # 세액이 가장 큰 후보 적용(같으면 앞선 후보 = 기본/중과 세율 우선)
    best = max(range(len(options)), key=lambda i: (options[i][0].tax, -i))
    candidates = tuple(
        RateCandidate(c.rate_type, c.label, c.tax, i == best) for i, (c, _) in enumerate(options)
    )
    chosen, summary_label = options[best]
    return RateOutcome(chosen.tax, chosen.rate_type, summary_label, candidates)
