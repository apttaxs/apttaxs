"""엔진 전용 입력/출력 dataclass (backend.md §1.1: Pydantic 모델에 의존하지 않음)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

from app.schemas.enums import AcquisitionCause, AssetType, ExemptionType, RateType


@dataclass(frozen=True)
class TaxExpenses:
    acquisition_tax: int = 0
    brokerage_fee: int = 0
    legal_fee: int = 0
    capital_expenditure: int = 0
    other: int = 0

    @property
    def total(self) -> int:
        return (
            self.acquisition_tax + self.brokerage_fee + self.legal_fee + self.capital_expenditure + self.other
        )


@dataclass(frozen=True)
class TaxInput:
    asset_type: AssetType
    acquisition_cause: AcquisitionCause
    acquisition_date: date
    transfer_date: date
    acquisition_price: int
    transfer_price: int
    expenses: TaxExpenses = field(default_factory=TaxExpenses)
    decedent_acquisition_date: date | None = None
    ownership_ratio: Decimal = Decimal(100)
    house_count: int = 1
    is_regulated_at_acquisition: bool = False
    is_regulated_at_transfer: bool = False
    residence_months: int = 0
    is_temporary_two_house: bool = False
    new_house_acquisition_date: date | None = None
    surcharge_excluded: bool = False
    is_non_business_land: bool = False
    is_unregistered: bool = False
    remaining_basic_deduction: int = 2_500_000


@dataclass(frozen=True)
class Step:
    code: str
    title: str
    formula: str | None = None
    amount: int | None = None
    note: str | None = None


@dataclass(frozen=True)
class RateCandidate:
    rate_type: RateType
    label: str
    tax: int
    applied: bool = False


@dataclass(frozen=True)
class TaxResult:
    # summary
    is_tax_exempt: bool
    exemption_type: ExemptionType
    transfer_gain: int
    taxable_gain: int
    ltcg_deduction_rate: Decimal
    ltcg_deduction: int
    transfer_income: int
    basic_deduction: int
    tax_base: int
    applied_rate_type: RateType | None
    applied_rate_label: str | None
    capital_gains_tax: int
    local_income_tax: int
    total_tax: int
    effective_tax_rate: Decimal
    filing_deadline: date
    # periods
    holding_years: int
    holding_months: int
    rate_holding_months: int
    residence_years: int
    # detail
    steps: tuple[Step, ...]
    rate_comparison: tuple[RateCandidate, ...]
    warnings: tuple[str, ...]
