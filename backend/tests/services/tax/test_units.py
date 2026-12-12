from datetime import date
from decimal import Decimal

import pytest

from app.services.tax.period import compute_periods, filing_deadline, full_years_months
from app.services.tax.rounding import floor_won, mul_ratio, pct, percent_of
from app.services.tax.rules import SurchargeRule, parse_setting_value, parse_settings

D = date.fromisoformat


@pytest.mark.parametrize(
    ("start", "end", "expected"),
    [
        ("2016-03-01", "2026-03-01", (10, 120)),
        ("2016-03-01", "2026-02-28", (9, 119)),
        ("2016-03-01", "2026-04-01", (10, 121)),
        ("2026-03-01", "2026-03-01", (0, 0)),
    ],
)
def test_full_years_months(start: str, end: str, expected: tuple[int, int]) -> None:
    assert full_years_months(D(start), D(end)) == expected


@pytest.mark.parametrize(
    ("transfer", "deadline"),
    [("2026-04-01", "2026-06-30"), ("2026-12-15", "2027-02-28"), ("2027-12-31", "2028-02-29")],
)
def test_filing_deadline(transfer: str, deadline: str) -> None:
    assert filing_deadline(D(transfer)) == D(deadline)


def test_compute_periods_residence_years() -> None:
    p = compute_periods(D("2020-01-01"), D("2026-01-01"), 35)
    assert p.residence_years == 2


def test_rounding() -> None:
    assert floor_won(Decimal("123.99")) == 123
    assert mul_ratio(880_000_000, 300_000_000, 1_500_000_000) == 176_000_000
    assert mul_ratio(10, 1, 3) == 3
    assert pct(Decimal("0.15")) == "15%"
    assert pct(Decimal("0.065")) == "6.5%"
    assert percent_of(1, 3) == Decimal("33.33")
    assert percent_of(1, 0) == Decimal("0.00")


def test_surcharge_suspension_bounds() -> None:
    r = SurchargeRule("MULTI_HOUSE_2", Decimal("0.2"), True, True, D("2022-05-10"), D("2026-05-09"))
    assert r.is_suspended(D("2022-05-10"))
    assert r.is_suspended(D("2026-05-09"))
    assert not r.is_suspended(D("2026-05-10"))
    assert not r.is_suspended(D("2022-05-09"))
    assert not SurchargeRule("X", Decimal(0), False, False).is_suspended(D("2026-01-01"))


def test_parse_setting_value() -> None:
    assert parse_setting_value("1", "BOOL") is True
    assert parse_setting_value("2017-08-03", "DATE") == D("2017-08-03")
    with pytest.raises(ValueError):
        parse_setting_value("x", "UNKNOWN")


def test_parse_settings_missing_key() -> None:
    with pytest.raises(KeyError, match="HIGH_PRICE_THRESHOLD"):
        parse_settings({"BASIC_DEDUCTION": ("2500000", "INT")})
