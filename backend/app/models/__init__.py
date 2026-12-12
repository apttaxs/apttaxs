"""모든 모델을 여기서 import 해야 Base.metadata / Alembic이 테이블을 인식합니다."""

from app.models.calculation import Calculation
from app.models.regulated_area import RegulatedArea
from app.models.tax_rule import (
    LtcgDeductionRate,
    ShortTermRate,
    SurchargeRule,
    TaxRateBracket,
    TaxRuleSet,
    TaxSetting,
)

__all__ = [
    "Calculation",
    "LtcgDeductionRate",
    "RegulatedArea",
    "ShortTermRate",
    "SurchargeRule",
    "TaxRateBracket",
    "TaxRuleSet",
    "TaxSetting",
]
