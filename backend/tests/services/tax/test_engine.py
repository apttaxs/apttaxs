"""backend.md §6 검증 테스트 케이스 (시드: 2023년 이후 양도분)."""

from __future__ import annotations

import dataclasses
from datetime import date
from decimal import Decimal
from typing import Any

import pytest

from app.schemas.enums import AcquisitionCause, AssetType, ExemptionType, RateType
from app.services.tax.engine import LOSS_WARNING, calculate
from app.services.tax.rate import SUSPENDED_WARNING
from app.services.tax.rules import TaxRules
from app.services.tax.types import TaxExpenses, TaxInput, TaxResult

D = date.fromisoformat


def make(
    asset_type: AssetType = AssetType.HOUSE,
    acq: str = "2016-03-01",
    tr: str = "2026-04-01",
    acq_price: int = 0,
    tr_price: int = 1,
    expense: int = 0,
    cause: AcquisitionCause = AcquisitionCause.PURCHASE,
    **kw: Any,
) -> TaxInput:
    return TaxInput(
        asset_type=asset_type,
        acquisition_cause=cause,
        acquisition_date=D(acq),
        transfer_date=D(tr),
        acquisition_price=acq_price,
        transfer_price=tr_price,
        expenses=TaxExpenses(other=expense),
        **kw,
    )


def step(r: TaxResult, code: str) -> Any:
    return next(s for s in r.steps if s.code == code)


def codes(r: TaxResult) -> list[str]:
    return [s.code for s in r.steps]


# TC-01 ─────────────────────────────────────────────────────────────
def test_tc01_one_house_full_exemption(rules: TaxRules) -> None:
    r = calculate(
        make(acq="2018-06-01", tr="2026-03-15", acq_price=500_000_000, tr_price=1_000_000_000), rules
    )
    assert r.exemption_type == ExemptionType.ONE_HOUSE_FULL
    assert r.is_tax_exempt
    assert r.total_tax == 0
    assert codes(r)[-1] == "EXEMPTION"  # 비과세 판정 단계에서 끝남
    assert r.taxable_gain == 0 and r.tax_base == 0


# TC-02 ─────────────────────────────────────────────────────────────
TC02 = dict(
    acq="2016-03-01",
    tr="2026-04-01",
    acq_price=600_000_000,
    tr_price=1_500_000_000,
    expense=20_000_000,
    house_count=1,
    residence_months=120,
)


def test_tc02_high_price_one_house_80pct(rules: TaxRules) -> None:
    r = calculate(make(**TC02), rules)
    assert r.exemption_type == ExemptionType.ONE_HOUSE_HIGH_PRICE
    assert r.transfer_gain == 880_000_000
    assert r.taxable_gain == 176_000_000
    assert r.ltcg_deduction_rate == Decimal("0.80")
    assert str(r.ltcg_deduction_rate) == "0.80"
    assert r.ltcg_deduction == 140_800_000
    assert r.transfer_income == 35_200_000
    assert r.basic_deduction == 2_500_000
    assert r.tax_base == 32_700_000
    assert r.applied_rate_type == RateType.PROGRESSIVE
    assert r.applied_rate_label == "기본세율 15% (누진공제 1,260,000원)"
    assert r.capital_gains_tax == 3_645_000
    assert r.local_income_tax == 364_500
    assert r.total_tax == 4_009_500
    assert r.filing_deadline == D("2026-06-30")
    assert r.effective_tax_rate == Decimal("0.46")
    assert (r.holding_years, r.holding_months, r.rate_holding_months, r.residence_years) == (10, 121, 121, 10)
    assert codes(r) == [
        "PERIODS",
        "NECESSARY_EXPENSES",
        "TRANSFER_GAIN",
        "EXEMPTION",
        "HIGH_PRICE_ALLOCATION",
        "LTCG_DEDUCTION",
        "TRANSFER_INCOME",
        "BASIC_DEDUCTION",
        "TAX_BASE",
        "RATE_DECISION",
        "LOCAL_TAX",
        "TOTAL",
    ]
    assert [c.applied for c in r.rate_comparison] == [True]


# TC-03 ─────────────────────────────────────────────────────────────
def test_tc03_two_houses_general(rules: TaxRules) -> None:
    r = calculate(
        make(
            acq="2020-01-10",
            tr="2026-02-10",
            acq_price=300_000_000,
            tr_price=400_000_000,
            expense=10_000_000,
            house_count=2,
        ),
        rules,
    )
    assert r.exemption_type == ExemptionType.NONE
    assert r.transfer_gain == 90_000_000
    assert r.ltcg_deduction_rate == Decimal("0.12")
    assert r.ltcg_deduction == 10_800_000
    assert r.transfer_income == 79_200_000
    assert r.tax_base == 76_700_000
    assert r.capital_gains_tax == 12_648_000
    assert r.local_income_tax == 1_264_800
    assert r.total_tax == 13_912_800


# TC-04 ─────────────────────────────────────────────────────────────
def test_tc04_short_term_comparison(rules: TaxRules) -> None:
    r = calculate(make(acq="2025-09-01", tr="2026-06-01", acq_price=500_000_000, tr_price=550_000_000), rules)
    assert r.exemption_type == ExemptionType.NONE
    assert r.transfer_gain == 50_000_000
    assert r.ltcg_deduction == 0
    assert r.tax_base == 47_500_000
    by_type = {c.rate_type: c for c in r.rate_comparison}
    assert by_type[RateType.PROGRESSIVE].tax == 5_865_000
    assert not by_type[RateType.PROGRESSIVE].applied
    assert by_type[RateType.SHORT_TERM].tax == 33_250_000
    assert by_type[RateType.SHORT_TERM].applied
    assert r.applied_rate_type == RateType.SHORT_TERM
    assert r.local_income_tax == 3_325_000
    assert r.total_tax == 36_575_000


# TC-05 ─────────────────────────────────────────────────────────────
def test_tc05_non_business_land(rules: TaxRules) -> None:
    r = calculate(
        make(
            AssetType.LAND,
            acq="2015-05-01",
            tr="2026-05-02",
            acq_price=100_000_000,
            tr_price=300_000_000,
            expense=5_000_000,
            is_non_business_land=True,
        ),
        rules,
    )
    assert r.transfer_gain == 195_000_000
    assert r.ltcg_deduction_rate == Decimal("0.22")
    assert r.ltcg_deduction == 42_900_000
    assert r.transfer_income == 152_100_000
    assert r.tax_base == 149_600_000
    assert r.applied_rate_type == RateType.PROGRESSIVE_SURCHARGE
    assert r.capital_gains_tax == 51_880_000
    assert r.local_income_tax == 5_188_000
    assert r.total_tax == 57_068_000


# TC-06 / TC-07 ─────────────────────────────────────────────────────
TC06 = dict(
    acq="2019-01-01",
    tr="2026-01-15",
    acq_price=400_000_000,
    tr_price=900_000_000,
    house_count=2,
    is_temporary_two_house=True,
    new_house_acquisition_date=D("2024-03-01"),
)


def test_tc06_temporary_two_house_exempt(rules: TaxRules) -> None:
    r = calculate(make(**TC06), rules)
    assert r.exemption_type == ExemptionType.ONE_HOUSE_FULL
    assert r.total_tax == 0


def test_tc07_temporary_two_house_deadline_passed(rules: TaxRules) -> None:
    r = calculate(make(**{**TC06, "new_house_acquisition_date": D("2022-12-01")}), rules)
    assert r.exemption_type == ExemptionType.NONE
    assert any("처분기한" in w for w in r.warnings)
    assert "처분기한" in (step(r, "EXEMPTION").note or "")
    # 일반 과세: 차익 5억, 7년 14%
    assert r.ltcg_deduction_rate == Decimal("0.14")
    assert r.tax_base == 427_500_000
    assert r.capital_gains_tax == 145_060_000
    assert r.total_tax == 159_566_000


def test_temporary_two_house_gap_too_short(rules: TaxRules) -> None:
    r = calculate(make(**{**TC06, "new_house_acquisition_date": D("2019-06-01"), "tr": "2021-06-01"}), rules)
    assert r.exemption_type == ExemptionType.NONE
    assert any("1년이 지난 뒤" in w for w in r.warnings)


# TC-08 ─────────────────────────────────────────────────────────────
def test_tc08_regulated_residence_not_met(rules: TaxRules) -> None:
    r = calculate(
        make(
            acq="2018-01-10",
            tr="2026-03-10",
            acq_price=700_000_000,
            tr_price=1_000_000_000,
            is_regulated_at_acquisition=True,
            residence_months=12,
        ),
        rules,
    )
    assert r.exemption_type == ExemptionType.NONE
    assert "거주" in (step(r, "EXEMPTION").note or "")
    assert r.ltcg_deduction_rate == Decimal("0.16")
    assert r.ltcg_deduction == 48_000_000
    assert r.capital_gains_tax == 74_870_000


def test_regulated_acquired_before_2017_08_03_no_residence_requirement(rules: TaxRules) -> None:
    r = calculate(
        make(
            acq="2017-08-02",
            tr="2026-03-10",
            acq_price=700_000_000,
            tr_price=1_000_000_000,
            is_regulated_at_acquisition=True,
        ),
        rules,
    )
    assert r.exemption_type == ExemptionType.ONE_HOUSE_FULL


# TC-09 ─────────────────────────────────────────────────────────────
def test_tc09_two_houses_regulated_within_suspension(rules: TaxRules) -> None:
    r = calculate(
        make(
            acq="2015-06-01",
            tr="2025-06-02",
            acq_price=500_000_000,
            tr_price=800_000_000,
            house_count=2,
            is_regulated_at_transfer=True,
        ),
        rules,
    )
    assert r.applied_rate_type == RateType.PROGRESSIVE
    assert all(c.rate_type != RateType.PROGRESSIVE_SURCHARGE for c in r.rate_comparison)
    assert r.ltcg_deduction_rate == Decimal("0.20")  # 일반 표 10년
    assert SUSPENDED_WARNING in r.warnings


# TC-10 ─────────────────────────────────────────────────────────────
@pytest.fixture
def rules_suspension_ended(rules: TaxRules) -> TaxRules:
    surcharges = {
        code: dataclasses.replace(rule, suspended_to=D("2021-12-31")) if code.startswith("MULTI") else rule
        for code, rule in rules.surcharges.items()
    }
    return dataclasses.replace(rules, surcharges=surcharges)


def test_tc10_three_houses_surcharge_after_suspension(rules_suspension_ended: TaxRules) -> None:
    r = calculate(
        make(
            acq="2015-06-01",
            tr="2026-08-03",
            acq_price=500_000_000,
            tr_price=800_000_000,
            house_count=3,
            is_regulated_at_transfer=True,
        ),
        rules_suspension_ended,
    )
    assert r.ltcg_deduction == 0
    assert r.ltcg_deduction_rate == Decimal("0.00")
    assert r.applied_rate_type == RateType.PROGRESSIVE_SURCHARGE
    assert r.tax_base == 297_500_000
    # 297,500,000 × (38% + 30%) − 19,940,000
    assert r.capital_gains_tax == 182_360_000
    assert "38% + 중과 30%p" in (r.applied_rate_label or "")
    assert SUSPENDED_WARNING not in r.warnings


def test_surcharge_excluded_house_not_surcharged(rules_suspension_ended: TaxRules) -> None:
    r = calculate(
        make(
            acq="2015-06-01",
            tr="2026-08-03",
            acq_price=500_000_000,
            tr_price=800_000_000,
            house_count=3,
            is_regulated_at_transfer=True,
            surcharge_excluded=True,
        ),
        rules_suspension_ended,
    )
    assert r.applied_rate_type == RateType.PROGRESSIVE
    assert r.ltcg_deduction_rate == Decimal("0.22")


def test_two_houses_not_regulated_no_surcharge(rules_suspension_ended: TaxRules) -> None:
    r = calculate(
        make(acq="2015-06-01", tr="2026-08-03", acq_price=500_000_000, tr_price=800_000_000, house_count=2),
        rules_suspension_ended,
    )
    assert r.applied_rate_type == RateType.PROGRESSIVE


# TC-11 ─────────────────────────────────────────────────────────────
def test_tc11_unregistered(rules: TaxRules) -> None:
    r = calculate(
        make(
            AssetType.LAND,
            acq="2015-01-01",
            tr="2026-01-02",
            acq_price=100_000_000,
            tr_price=200_000_000,
            is_unregistered=True,
        ),
        rules,
    )
    assert r.ltcg_deduction == 0
    assert r.basic_deduction == 0
    assert r.tax_base == 100_000_000
    assert r.applied_rate_type == RateType.UNREGISTERED
    assert r.capital_gains_tax == 70_000_000
    assert [c.rate_type for c in r.rate_comparison] == [RateType.UNREGISTERED]


def test_unregistered_house_not_exempt(rules: TaxRules) -> None:
    r = calculate(
        make(
            acq="2018-06-01",
            tr="2026-03-15",
            acq_price=500_000_000,
            tr_price=1_000_000_000,
            is_unregistered=True,
        ),
        rules,
    )
    assert r.exemption_type == ExemptionType.NONE
    assert r.capital_gains_tax == mul70(r.tax_base)


def mul70(n: int) -> int:
    return n * 7 // 10


# TC-12 ─────────────────────────────────────────────────────────────
def test_tc12_loss(rules: TaxRules) -> None:
    r = calculate(
        make(acq="2018-06-01", tr="2026-03-15", acq_price=500_000_000, tr_price=400_000_000, house_count=3),
        rules,
    )
    assert r.transfer_gain == -100_000_000
    assert r.total_tax == 0 and r.capital_gains_tax == 0 and r.local_income_tax == 0
    assert LOSS_WARNING in r.warnings
    assert not r.is_tax_exempt
    assert r.effective_tax_rate == Decimal("0.00")


# TC-13 ─────────────────────────────────────────────────────────────
def test_tc13_joint_ownership_50(rules: TaxRules) -> None:
    r = calculate(make(**TC02, ownership_ratio=Decimal(50)), rules)
    assert r.taxable_gain == 88_000_000
    assert r.ltcg_deduction == 70_400_000
    assert r.transfer_income == 17_600_000
    assert r.tax_base == 15_100_000
    assert r.capital_gains_tax == 1_005_000
    assert r.local_income_tax == 100_500
    assert r.total_tax == 1_105_500
    assert codes(r).index("HIGH_PRICE_ALLOCATION") < codes(r).index("OWNERSHIP")
    assert any("공동명의" in w for w in r.warnings)


# TC-14 ─────────────────────────────────────────────────────────────
def test_tc14_price_exactly_threshold_is_full_exempt(rules: TaxRules) -> None:
    r = calculate(
        make(acq="2018-06-01", tr="2026-03-15", acq_price=500_000_000, tr_price=1_200_000_000), rules
    )
    assert r.exemption_type == ExemptionType.ONE_HOUSE_FULL


def test_tc14_price_one_won_over_threshold_is_high_price(rules: TaxRules) -> None:
    r = calculate(
        make(acq="2018-06-01", tr="2026-03-15", acq_price=500_000_000, tr_price=1_200_000_001), rules
    )
    assert r.exemption_type == ExemptionType.ONE_HOUSE_HIGH_PRICE


def test_tc14_holding_exactly_two_years(rules: TaxRules) -> None:
    r = calculate(make(acq="2024-03-01", tr="2026-03-01", acq_price=500_000_000, tr_price=600_000_000), rules)
    assert r.holding_years == 2
    assert r.exemption_type == ExemptionType.ONE_HOUSE_FULL
    r2 = calculate(
        make(acq="2024-03-01", tr="2026-02-28", acq_price=500_000_000, tr_price=600_000_000), rules
    )
    assert r2.exemption_type == ExemptionType.NONE


def test_tc14_tax_base_exactly_14m_uses_6pct(rules: TaxRules) -> None:
    r = calculate(
        make(AssetType.LAND, acq="2023-01-01", tr="2025-06-01", acq_price=100_000_000, tr_price=116_500_000),
        rules,
    )
    assert r.tax_base == 14_000_000
    assert r.capital_gains_tax == 840_000
    assert r.applied_rate_label == "기본세율 6% (누진공제 0원)"


# TC-15 ─────────────────────────────────────────────────────────────
def test_tc15_inheritance_rate_period_from_decedent(rules: TaxRules) -> None:
    r = calculate(
        make(
            AssetType.LAND,
            cause=AcquisitionCause.INHERITANCE,
            acq="2025-10-01",
            tr="2026-03-01",
            acq_price=100_000_000,
            tr_price=200_000_000,
            decedent_acquisition_date=D("2010-01-01"),
        ),
        rules,
    )
    assert r.holding_years == 0
    assert r.rate_holding_months == 194
    assert all(c.rate_type != RateType.SHORT_TERM for c in r.rate_comparison)
    assert r.ltcg_deduction == 0
    assert r.capital_gains_tax == 18_685_000  # 97,500,000 × 35% − 15,440,000


def test_inheritance_without_decedent_date_warns(rules: TaxRules) -> None:
    r = calculate(
        make(
            AssetType.LAND,
            cause=AcquisitionCause.INHERITANCE,
            acq="2025-10-01",
            tr="2026-03-01",
            acq_price=100_000_000,
            tr_price=200_000_000,
        ),
        rules,
    )
    assert any("피상속인 취득일이 없어" in w for w in r.warnings)
    assert any(c.rate_type == RateType.SHORT_TERM and c.applied for c in r.rate_comparison)


# 기타 분기 ──────────────────────────────────────────────────────────
def test_presale_right_no_ltcg_and_short_term(rules: TaxRules) -> None:
    r = calculate(
        make(
            AssetType.PRESALE_RIGHT,
            acq="2021-01-01",
            tr="2026-01-02",
            acq_price=100_000_000,
            tr_price=200_000_000,
        ),
        rules,
    )
    assert r.ltcg_deduction == 0
    assert r.applied_rate_type == RateType.SHORT_TERM  # 분양권 1년 이상 60%
    assert r.capital_gains_tax == (100_000_000 - 2_500_000) * 6 // 10


def test_occupancy_right_warns_about_ltcg(rules: TaxRules) -> None:
    r = calculate(
        make(
            AssetType.OCCUPANCY_RIGHT,
            acq="2015-01-01",
            tr="2026-01-02",
            acq_price=100_000_000,
            tr_price=200_000_000,
            house_count=2,
        ),
        rules,
    )
    assert r.ltcg_deduction_rate == Decimal("0.22")
    assert any("조합원입주권" in w for w in r.warnings)


def test_high_price_short_residence_uses_general_table(rules: TaxRules) -> None:
    r = calculate(make(**{**TC02, "residence_months": 12}), rules)
    assert r.exemption_type == ExemptionType.ONE_HOUSE_HIGH_PRICE
    assert r.ltcg_deduction_rate == Decimal("0.20")


def test_one_house_residence_2y_holding_3y(rules: TaxRules) -> None:
    # 보유 3년(12%) + 거주 2년(8%) = 20%
    r = calculate(
        make(
            acq="2023-01-01",
            tr="2026-01-02",
            acq_price=1_000_000_000,
            tr_price=1_500_000_000,
            residence_months=24,
        ),
        rules,
    )
    assert r.ltcg_deduction_rate == Decimal("0.20")


def test_remaining_basic_deduction_partial(rules: TaxRules) -> None:
    r = calculate(make(**TC02, remaining_basic_deduction=1_000_000), rules)
    assert r.basic_deduction == 1_000_000
    assert r.tax_base == 34_200_000
