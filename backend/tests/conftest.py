"""공통 fixture. 엔진 테스트는 DB 없이 시드 데이터(app/seed/data.py)로 TaxRules를 만듭니다."""

from __future__ import annotations

import os

# backend/.env 가 운영값(APP_ENV=production → PostgreSQL)이어도 테스트는 항상 로컬 SQLite를 씁니다.
# 환경 변수가 .env 보다 우선합니다. app.* import 전에 설정해야 합니다.
os.environ["APP_ENV"] = "test"
os.environ.pop("DATABASE_URL", None)

from datetime import date
from decimal import Decimal
from typing import Any

import pytest

from app.seed.data import RULE_SETS
from app.services.tax.rules import (
    Bracket,
    LtcgRate,
    ShortTermRate,
    SurchargeRule,
    TaxRules,
    parse_settings,
)


def _d(v: str | None) -> date | None:
    return date.fromisoformat(v) if v else None


def rules_from_seed(data: dict[str, Any], rule_set_id: int = 1) -> TaxRules:
    return TaxRules(
        rule_set_id=rule_set_id,
        rule_set_name=data["name"],
        effective_from=date.fromisoformat(data["effective_from"]),
        brackets=tuple(Bracket(lo, hi, Decimal(r), pd) for lo, hi, r, pd in data["brackets"]),
        short_term_rates=tuple(
            ShortTermRate(g, lo, hi, Decimal(r)) for g, lo, hi, r in data["short_term_rates"]
        ),
        surcharges={
            s["code"]: SurchargeRule(
                code=s["code"],
                additional_rate=Decimal(s["additional_rate"]),
                requires_regulated_area=bool(s["requires_regulated_area"]),
                exclude_ltcg_deduction=bool(s["exclude_ltcg_deduction"]),
                suspended_from=_d(s["suspended_from"]),
                suspended_to=_d(s["suspended_to"]),
            )
            for s in data["surcharges"]
        },
        ltcg_rates={
            t: tuple(LtcgRate(lo, hi, Decimal(r)) for lo, hi, r in rows)
            for t, rows in data["ltcg_rates"].items()
        },
        settings=parse_settings({k: (v, vt) for k, v, vt, _ in data["settings"]}),
    )


@pytest.fixture(scope="session")
def rules() -> TaxRules:
    return rules_from_seed(RULE_SETS[0])
