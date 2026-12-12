"""계산 요청/응답 스키마 (backend.md §3.2 ~ §3.4). 프론트엔드 src/api/types.ts 와 1:1로 대응합니다."""

from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field

from app.schemas.enums import AcquisitionCause, AssetType, ExemptionType, RateType

MAX_AMOUNT = 1_000_000_000_000
Money = int


class Expenses(BaseModel):
    acquisition_tax: Money = Field(0, ge=0, le=MAX_AMOUNT, description="취득세")
    brokerage_fee: Money = Field(0, ge=0, le=MAX_AMOUNT, description="중개수수료")
    legal_fee: Money = Field(0, ge=0, le=MAX_AMOUNT, description="법무사·세무사 수수료")
    capital_expenditure: Money = Field(0, ge=0, le=MAX_AMOUNT, description="자본적 지출")
    other: Money = Field(0, ge=0, le=MAX_AMOUNT, description="기타 경비")


class CalculationRequest(BaseModel):
    asset_type: AssetType = Field(description="자산 종류")
    acquisition_cause: AcquisitionCause = Field(description="취득 원인")
    acquisition_date: date = Field(description="취득일")
    transfer_date: date = Field(description="양도일")
    decedent_acquisition_date: date | None = Field(None, description="피상속인 취득일")
    acquisition_price: Money = Field(ge=0, le=MAX_AMOUNT, description="취득가액")
    transfer_price: Money = Field(gt=0, le=MAX_AMOUNT, description="양도가액")
    expenses: Expenses = Field(default_factory=Expenses, description="필요경비")
    ownership_ratio: Decimal = Field(Decimal(100), gt=0, le=100, description="지분율(%)")
    house_count: int = Field(1, ge=1, le=99, description="세대 보유 주택 수")
    is_regulated_at_acquisition: bool = Field(False, description="취득 당시 조정대상지역")
    is_regulated_at_transfer: bool = Field(False, description="양도 당시 조정대상지역")
    residence_months: int = Field(0, ge=0, description="거주기간(개월)")
    is_temporary_two_house: bool = Field(False, description="일시적 2주택 특례")
    new_house_acquisition_date: date | None = Field(None, description="신규 주택 취득일")
    surcharge_excluded: bool = Field(False, description="중과 배제 주택")
    is_non_business_land: bool = Field(False, description="비사업용 토지")
    is_unregistered: bool = Field(False, description="미등기 양도")
    remaining_basic_deduction: Money = Field(2_500_000, ge=0, le=2_500_000, description="올해 남은 기본공제")
    # TODO(M3): backend.md §3.2 V1 ~ V10 검증을 model_validator로 구현


class SaveCalculationRequest(BaseModel):
    title: str | None = None
    memo: str | None = None
    input: CalculationRequest


class RuleSetRef(BaseModel):
    id: int
    name: str
    effective_from: date


class Summary(BaseModel):
    is_tax_exempt: bool
    exemption_type: ExemptionType
    transfer_gain: Money
    taxable_gain: Money
    ltcg_deduction_rate: Decimal
    ltcg_deduction: Money
    transfer_income: Money
    basic_deduction: Money
    tax_base: Money
    applied_rate_type: RateType | None
    applied_rate_label: str | None
    capital_gains_tax: Money
    local_income_tax: Money
    total_tax: Money
    effective_tax_rate: Decimal
    filing_deadline: date


class Periods(BaseModel):
    holding_years: int
    holding_months: int
    rate_holding_months: int
    residence_years: int


class CalcStep(BaseModel):
    code: str
    title: str
    formula: str | None = None
    amount: Money | None = None
    note: str | None = None


class RateCandidate(BaseModel):
    rate_type: RateType
    label: str
    tax: Money
    applied: bool


class CalculationResult(BaseModel):
    calculation_id: int | None = None
    engine_version: str
    rule_set: RuleSetRef
    summary: Summary
    periods: Periods
    steps: list[CalcStep]
    rate_comparison: list[RateCandidate]
    warnings: list[str]
    disclaimer: str


class CalculationListItem(BaseModel):
    id: int
    title: str
    asset_type: AssetType
    acquisition_date: date
    transfer_date: date
    transfer_price: Money
    is_tax_exempt: bool
    total_tax: Money
    created_at: str


class CalculationPage(BaseModel):
    items: list[CalculationListItem]
    page: int
    size: int
    total: int


class CalculationDetail(BaseModel):
    id: int
    title: str
    memo: str | None
    created_at: str
    updated_at: str
    input: CalculationRequest
    result: CalculationResult


class CalculationPatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=100)
    memo: str | None = Field(None, max_length=1000)
