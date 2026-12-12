"""보유·거주기간과 신고기한 계산 (backend.md §4.1)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from dateutil.relativedelta import relativedelta


def full_years_months(start: date, end: date) -> tuple[int, int]:
    """start~end의 (만 년수, 만 개월수). end < start면 (0, 0)."""
    if end <= start:
        return 0, 0
    d = relativedelta(end, start)
    return d.years, d.years * 12 + d.months


def add_years(d: date, years: int) -> date:
    """윤년 2/29 + n년은 2/28로 보정(relativedelta 규칙)."""
    return d + relativedelta(years=years)


def filing_deadline(transfer_date: date) -> date:
    """예정신고 기한: 양도월 말일부터 2개월 → (양도월 + 2개월)의 말일."""
    first_of_month = transfer_date.replace(day=1)
    return first_of_month + relativedelta(months=3) - timedelta(days=1)


@dataclass(frozen=True)
class Periods:
    holding_years: int  # 장특공·비과세 판정용(취득일/상속개시일부터)
    holding_months: int
    rate_holding_months: int  # 세율 판정용(상속이면 피상속인 취득일부터)
    residence_years: int


def compute_periods(
    acquisition_date: date,
    transfer_date: date,
    residence_months: int,
    rate_start_date: date | None = None,
) -> Periods:
    years, months = full_years_months(acquisition_date, transfer_date)
    _, rate_months = full_years_months(rate_start_date or acquisition_date, transfer_date)
    return Periods(
        holding_years=years,
        holding_months=months,
        rate_holding_months=rate_months,
        residence_years=residence_months // 12,
    )
