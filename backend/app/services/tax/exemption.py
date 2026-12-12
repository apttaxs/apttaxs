"""1세대1주택 비과세 판정과 고가주택 안분 (backend.md §4.3)."""

from __future__ import annotations

from dataclasses import dataclass

from app.schemas.enums import AssetType, ExemptionType
from app.services.tax.period import Periods, add_years
from app.services.tax.rounding import mul_ratio
from app.services.tax.rules import Settings
from app.services.tax.types import TaxInput


@dataclass(frozen=True)
class ExemptionDecision:
    exemption_type: ExemptionType
    reasons: tuple[str, ...]  # 탈락 사유(대상이면 빈 튜플)
    warnings: tuple[str, ...]  # 사용자에게 알릴 내용(일시적 2주택 요건 미충족 등)

    @property
    def eligible(self) -> bool:
        """1세대1주택 비과세 대상(전액 비과세 또는 고가주택)."""
        return self.exemption_type != ExemptionType.NONE


def _temporary_two_house_failures(inp: TaxInput, s: Settings) -> list[str]:
    fails: list[str] = []
    new_date = inp.new_house_acquisition_date
    if new_date is None:
        return ["일시적 2주택: 신규 주택 취득일이 없습니다."]
    min_new = add_years(inp.acquisition_date, s.temp_two_house_min_gap_years)
    if new_date < min_new:
        fails.append(
            f"일시적 2주택: 종전 주택 취득일부터 {s.temp_two_house_min_gap_years}년이 지난 뒤 "
            f"신규 주택을 취득해야 합니다(신규 주택 취득일 {new_date})."
        )
    deadline = add_years(new_date, s.temp_two_house_disposal_years)
    if inp.transfer_date > deadline:
        fails.append(
            f"일시적 2주택: 처분기한({s.temp_two_house_disposal_years}년, {deadline})을 넘겨 양도했습니다."
        )
    return fails


def judge_exemption(inp: TaxInput, periods: Periods, s: Settings) -> ExemptionDecision:
    reasons: list[str] = []
    warnings: list[str] = []

    if inp.asset_type != AssetType.HOUSE:
        reasons.append("주택이 아니므로 1세대1주택 비과세 대상이 아닙니다.")
        return ExemptionDecision(ExemptionType.NONE, tuple(reasons), ())

    if inp.is_unregistered:
        reasons.append("미등기 양도는 비과세를 적용하지 않습니다.")

    if inp.house_count == 1:
        pass
    elif inp.house_count == 2 and inp.is_temporary_two_house:
        temp_fails = _temporary_two_house_failures(inp, s)
        reasons.extend(temp_fails)
        warnings.extend(temp_fails)
    else:
        reasons.append(f"세대 보유 주택 수가 {inp.house_count}채입니다.")

    if periods.holding_years < s.one_house_min_holding_years:
        reasons.append(
            f"보유기간이 {s.one_house_min_holding_years}년 미만입니다(보유 {periods.holding_years}년)."
        )

    if (
        inp.is_regulated_at_acquisition
        and inp.acquisition_date >= s.residence_requirement_from
        and periods.residence_years < s.one_house_min_residence_years
    ):
        reasons.append(
            f"조정대상지역에서 취득한 주택은 {s.one_house_min_residence_years}년 이상 거주해야 합니다"
            f"(거주 {periods.residence_years}년)."
        )

    if reasons:
        return ExemptionDecision(ExemptionType.NONE, tuple(reasons), tuple(warnings))
    if inp.transfer_price > s.high_price_threshold:
        return ExemptionDecision(ExemptionType.ONE_HOUSE_HIGH_PRICE, (), ())
    return ExemptionDecision(ExemptionType.ONE_HOUSE_FULL, (), ())


def high_price_taxable_gain(transfer_gain: int, transfer_price: int, threshold: int) -> int:
    """과세대상 양도차익 = 양도차익 × (양도가액 − 기준금액) / 양도가액."""
    return mul_ratio(transfer_gain, transfer_price - threshold, transfer_price)
