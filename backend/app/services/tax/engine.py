"""계산 파이프라인 조립 (backend.md §4.2). DB·FastAPI·Pydantic 요청 모델에 의존하지 않습니다."""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from app.schemas.enums import AcquisitionCause, AssetType, ExemptionType
from app.services.tax.exemption import high_price_taxable_gain, judge_exemption
from app.services.tax.ltcg import decide_ltcg
from app.services.tax.period import Periods, compute_periods, filing_deadline
from app.services.tax.rate import decide_rate, decide_surcharge
from app.services.tax.rounding import mul_rate, mul_ratio, pct, percent_of, rate2, won
from app.services.tax.rules import TaxRules
from app.services.tax.types import RateCandidate, Step, TaxInput, TaxResult

REGULATED_INPUT_WARNING = "조정대상지역 여부는 사용자 입력값 기준입니다."
LOSS_WARNING = "양도차손이 발생했습니다."
JOINT_OWNERSHIP_WARNING = "공동명의는 명의자마다 따로 계산해야 합니다. 이 결과는 입력한 지분 1인 기준입니다."
OCCUPANCY_LTCG_WARNING = (
    "조합원입주권은 관리처분계획인가 전 기간에만 장기보유특별공제를 적용해야 하지만, "
    "1차 버전은 전체 양도차익에 일반 공제표를 적용했습니다."
)
NO_DECEDENT_DATE_WARNING = (
    "피상속인 취득일이 없어 상속개시일(취득일)부터 세율 판정용 보유기간을 계산했습니다."
)
_ZERO = Decimal(0)


def _periods_step(inp: TaxInput, p: Periods, rate_start: date) -> Step:
    note = f"보유 {p.holding_years}년({p.holding_months}개월), 거주 {p.residence_years}년"
    if p.rate_holding_months != p.holding_months:
        note += f", 세율 판정용 보유 {p.rate_holding_months}개월(피상속인 취득일 {rate_start}부터)"
    return Step(
        "PERIODS",
        "기간 계산",
        f"취득일 {inp.acquisition_date} ~ 양도일 {inp.transfer_date}",
        None,
        note,
    )


def _zero_result(
    inp: TaxInput,
    p: Periods,
    exemption_type: ExemptionType,
    transfer_gain: int,
    steps: list[Step],
    warnings: list[str],
) -> TaxResult:
    return TaxResult(
        is_tax_exempt=exemption_type == ExemptionType.ONE_HOUSE_FULL,
        exemption_type=exemption_type,
        transfer_gain=transfer_gain,
        taxable_gain=0,
        ltcg_deduction_rate=rate2(_ZERO),
        ltcg_deduction=0,
        transfer_income=0,
        basic_deduction=0,
        tax_base=0,
        applied_rate_type=None,
        applied_rate_label=None,
        capital_gains_tax=0,
        local_income_tax=0,
        total_tax=0,
        effective_tax_rate=percent_of(0, transfer_gain),
        filing_deadline=filing_deadline(inp.transfer_date),
        holding_years=p.holding_years,
        holding_months=p.holding_months,
        rate_holding_months=p.rate_holding_months,
        residence_years=p.residence_years,
        steps=tuple(steps),
        rate_comparison=(),
        warnings=tuple(dict.fromkeys(warnings)),
    )


def calculate(inp: TaxInput, rules: TaxRules) -> TaxResult:
    s = rules.settings
    steps: list[Step] = []
    warnings: list[str] = []

    if inp.asset_type in (AssetType.HOUSE, AssetType.OCCUPANCY_RIGHT):
        warnings.append(REGULATED_INPUT_WARNING)

    # 1. 기간
    rate_start = inp.acquisition_date
    if inp.acquisition_cause == AcquisitionCause.INHERITANCE:
        if inp.decedent_acquisition_date is None:
            warnings.append(NO_DECEDENT_DATE_WARNING)
        else:
            rate_start = inp.decedent_acquisition_date
    p = compute_periods(inp.acquisition_date, inp.transfer_date, inp.residence_months, rate_start)
    steps.append(_periods_step(inp, p, rate_start))

    # 2. 필요경비
    e = inp.expenses
    expenses = e.total
    steps.append(
        Step(
            "NECESSARY_EXPENSES",
            "필요경비 합계",
            f"취득세 {won(e.acquisition_tax)} + 중개수수료 {won(e.brokerage_fee)} + 법무·세무 {won(e.legal_fee)}"
            f" + 자본적 지출 {won(e.capital_expenditure)} + 기타 {won(e.other)}",
            expenses,
        )
    )

    # 3. 양도차익
    gain = inp.transfer_price - inp.acquisition_price - expenses
    steps.append(
        Step(
            "TRANSFER_GAIN",
            "양도차익",
            f"양도가액 {won(inp.transfer_price)} − 취득가액 {won(inp.acquisition_price)} − 필요경비 {won(expenses)}",
            gain,
            "양도차손" if gain <= 0 else None,
        )
    )
    if gain <= 0:
        warnings.append(LOSS_WARNING)
        return _zero_result(inp, p, ExemptionType.NONE, gain, steps, warnings)

    # 4. 비과세 판정
    ex = judge_exemption(inp, p, s)
    warnings.extend(ex.warnings)
    if ex.exemption_type == ExemptionType.ONE_HOUSE_FULL:
        ex_note = f"1세대1주택 비과세 요건 충족, 양도가액 {won(s.high_price_threshold)}원 이하 → 전액 비과세"
    elif ex.exemption_type == ExemptionType.ONE_HOUSE_HIGH_PRICE:
        ex_note = (
            f"1세대1주택 비과세 요건 충족, 양도가액 {won(s.high_price_threshold)}원 초과 → 초과분만 과세"
        )
    else:
        ex_note = "비과세 대상 아님: " + " ".join(ex.reasons)
    steps.append(Step("EXEMPTION", "비과세 판정", None, None, ex_note))
    if ex.exemption_type == ExemptionType.ONE_HOUSE_FULL:
        return _zero_result(inp, p, ex.exemption_type, gain, steps, warnings)

    taxable = gain
    # 5. 고가주택 안분 (전체 양도가액 기준이라 지분 반영보다 먼저)
    if ex.exemption_type == ExemptionType.ONE_HOUSE_HIGH_PRICE:
        taxable = high_price_taxable_gain(gain, inp.transfer_price, s.high_price_threshold)
        steps.append(
            Step(
                "HIGH_PRICE_ALLOCATION",
                "고가주택 안분",
                f"양도차익 {won(gain)} × (양도가액 {won(inp.transfer_price)} − {won(s.high_price_threshold)})"
                f" ÷ 양도가액 {won(inp.transfer_price)}",
                taxable,
            )
        )

    # 6. 지분 반영
    if inp.ownership_ratio != 100:
        before = taxable
        taxable = mul_ratio(taxable, inp.ownership_ratio, 100)
        steps.append(
            Step(
                "OWNERSHIP",
                "지분 반영",
                f"{won(before)} × 지분율 {inp.ownership_ratio.normalize():f}%",
                taxable,
            )
        )
        warnings.append(JOINT_OWNERSHIP_WARNING)

    # 중과 여부를 먼저 판정 (장특공 배제에 영향, §4.5-4)
    sur = decide_surcharge(inp, ex.eligible, rules)
    warnings.extend(sur.warnings)

    # 7. 장기보유특별공제
    lt = decide_ltcg(inp, p, ex.exemption_type, sur.rule, rules)
    ltcg = mul_rate(taxable, lt.rate)
    steps.append(
        Step("LTCG_DEDUCTION", "장기보유특별공제", f"{won(taxable)} × {pct(lt.rate)}", ltcg, lt.note)
    )
    if inp.asset_type == AssetType.OCCUPANCY_RIGHT and lt.rate > 0:
        warnings.append(OCCUPANCY_LTCG_WARNING)

    # 8. 양도소득금액
    income = taxable - ltcg
    steps.append(
        Step("TRANSFER_INCOME", "양도소득금액", f"{won(taxable)} − 장기보유특별공제 {won(ltcg)}", income)
    )

    # 9. 기본공제
    basic = 0 if inp.is_unregistered else min(inp.remaining_basic_deduction, s.basic_deduction, income)
    steps.append(
        Step(
            "BASIC_DEDUCTION",
            "양도소득 기본공제",
            f"min(남은 기본공제 {won(inp.remaining_basic_deduction)}, 양도소득금액 {won(income)})",
            basic,
            "미등기 양도는 기본공제를 적용하지 않습니다." if inp.is_unregistered else None,
        )
    )

    # 10. 과세표준
    base = income - basic
    steps.append(Step("TAX_BASE", "과세표준", f"{won(income)} − 기본공제 {won(basic)}", base))

    # 11. 세율 판정·산출세액
    ro = decide_rate(inp, base, p.rate_holding_months, sur.rule, rules)
    steps.append(
        Step(
            "RATE_DECISION",
            "세율 판정·산출세액",
            f"과세표준 {won(base)} × {ro.label}",
            ro.tax,
            _comparison_note(ro.candidates),
        )
    )

    # 12. 지방소득세
    local = mul_rate(ro.tax, s.local_tax_rate)
    steps.append(Step("LOCAL_TAX", "지방소득세", f"산출세액 {won(ro.tax)} × {pct(s.local_tax_rate)}", local))

    # 13. 합계
    total = ro.tax + local
    steps.append(Step("TOTAL", "총 납부세액", f"양도소득세 {won(ro.tax)} + 지방소득세 {won(local)}", total))

    return TaxResult(
        is_tax_exempt=False,
        exemption_type=ex.exemption_type,
        transfer_gain=gain,
        taxable_gain=taxable,
        ltcg_deduction_rate=rate2(lt.rate),
        ltcg_deduction=ltcg,
        transfer_income=income,
        basic_deduction=basic,
        tax_base=base,
        applied_rate_type=ro.rate_type,
        applied_rate_label=ro.label,
        capital_gains_tax=ro.tax,
        local_income_tax=local,
        total_tax=total,
        effective_tax_rate=percent_of(total, gain),
        filing_deadline=filing_deadline(inp.transfer_date),
        holding_years=p.holding_years,
        holding_months=p.holding_months,
        rate_holding_months=p.rate_holding_months,
        residence_years=p.residence_years,
        steps=tuple(steps),
        rate_comparison=ro.candidates,
        warnings=tuple(dict.fromkeys(warnings)),  # 순서 유지 중복 제거
    )


def _comparison_note(cands: tuple[RateCandidate, ...]) -> str | None:
    if len(cands) < 2:
        return None
    parts = [f"{c.label} {won(c.tax)}원{' ✔' if c.applied else ''}" for c in cands]
    return "비교과세(큰 세액 적용): " + " / ".join(parts)
