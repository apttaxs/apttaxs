"""절사·포맷 규칙 (backend.md §4.1). 모든 단계 금액은 원 미만 절사."""

from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal

_ZERO = Decimal(0)
_HUNDREDTH = Decimal("0.01")


def floor_won(value: Decimal | int) -> int:
    """원 미만 절사(0 방향)."""
    return int(Decimal(value).to_integral_value(rounding=ROUND_DOWN))


def mul_rate(amount: int, rate: Decimal) -> int:
    """금액 × 비율, 원 미만 절사."""
    return floor_won(Decimal(amount) * rate)


def mul_ratio(amount: int, numerator: int | Decimal, denominator: int | Decimal) -> int:
    """금액 × 분자 / 분모, 원 미만 절사. 나눗셈은 마지막에 한 번만 합니다."""
    return floor_won(Decimal(amount) * Decimal(numerator) / Decimal(denominator))


def rate2(value: Decimal) -> Decimal:
    """비율 표시용 소수 둘째 자리(예: 0.8 → 0.80)."""
    return value.quantize(_HUNDREDTH, rounding=ROUND_HALF_UP)


def percent_of(part: int, whole: int) -> Decimal:
    """part / whole × 100, 소수 둘째 자리 반올림. whole <= 0이면 0.00."""
    if whole <= 0:
        return _ZERO.quantize(_HUNDREDTH)
    return (Decimal(part) * 100 / Decimal(whole)).quantize(_HUNDREDTH, rounding=ROUND_HALF_UP)


def won(amount: int) -> str:
    """1500000000 → '1,500,000,000'."""
    return f"{amount:,}"


def pct(rate: Decimal) -> str:
    """Decimal('0.15') → '15%', Decimal('0.065') → '6.5%'."""
    p = (rate * 100).normalize()
    text = f"{p:f}"
    return f"{text}%"
