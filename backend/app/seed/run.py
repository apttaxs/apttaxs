"""시드 실행: `python -m app.seed.run` (db.md §5).

멱등성: 규칙 세트는 effective_from 기준 upsert(하위 표는 통째로 교체),
조정대상지역은 (sido, sigungu, eupmyeondong, designated_date) 기준 upsert.
규칙 세트 행 자체는 지우지 않습니다 — calculation이 RESTRICT FK로 참조하기 때문입니다.
"""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import (
    LtcgDeductionRate,
    RegulatedArea,
    ShortTermRate,
    SurchargeRule,
    TaxRateBracket,
    TaxRuleSet,
    TaxSetting,
)
from app.seed.data import REGULATED_AREAS, RULE_SETS


class SeedError(Exception):
    pass


def _validate_no_overlap(rule_sets: list[dict[str, Any]]) -> None:
    """규칙 세트 기간 겹침 검증 (db.md §3.1)."""
    ordered = sorted(rule_sets, key=lambda r: r["effective_from"])
    for prev, cur in zip(ordered, ordered[1:], strict=False):
        prev_to = prev["effective_to"]
        if prev_to is None or prev_to > cur["effective_from"]:
            raise SeedError(
                f"규칙 세트 기간이 겹칩니다: {prev['effective_from']}~{prev_to} / {cur['effective_from']}~"
            )


def _upsert_rule_set(db: Session, data: dict[str, Any]) -> TaxRuleSet:
    rs = db.scalar(select(TaxRuleSet).where(TaxRuleSet.effective_from == data["effective_from"]))
    if rs is None:
        rs = TaxRuleSet(effective_from=data["effective_from"])
        db.add(rs)
    rs.name = data["name"]
    rs.effective_to = data["effective_to"]
    rs.description = data.get("description")
    rs.source_url = data.get("source_url")

    # 하위 표 교체: 기존 행 삭제(delete-orphan) 후 flush해서 UNIQUE 충돌을 피합니다.
    rs.brackets.clear()
    rs.short_term_rates.clear()
    rs.surcharges.clear()
    rs.ltcg_rates.clear()
    rs.settings.clear()
    db.flush()

    rs.brackets.extend(
        TaxRateBracket(lower_bound=lo, upper_bound=hi, rate=rate, progressive_deduction=pd, sort_order=i)
        for i, (lo, hi, rate, pd) in enumerate(data["brackets"], start=1)
    )
    rs.short_term_rates.extend(
        ShortTermRate(asset_group=g, min_months=lo, max_months=hi, rate=rate)
        for g, lo, hi, rate in data["short_term_rates"]
    )
    rs.surcharges.extend(SurchargeRule(**s) for s in data["surcharges"])
    rs.ltcg_rates.extend(
        LtcgDeductionRate(table_type=t, min_years=lo, max_years=hi, rate=rate)
        for t, rows in data["ltcg_rates"].items()
        for lo, hi, rate in rows
    )
    rs.settings.extend(
        TaxSetting(key=k, value=v, value_type=vt, description=d) for k, v, vt, d in data["settings"]
    )
    return rs


def _upsert_regulated_areas(db: Session) -> int:
    count = 0
    for sido, sigungu, emd, designated, released, note in REGULATED_AREAS:
        row = db.scalar(
            select(RegulatedArea).where(
                RegulatedArea.sido == sido,
                RegulatedArea.sigungu == sigungu,
                RegulatedArea.eupmyeondong.is_(None) if emd is None else RegulatedArea.eupmyeondong == emd,
                RegulatedArea.designated_date == designated,
            )
        )
        if row is None:
            row = RegulatedArea(sido=sido, sigungu=sigungu, eupmyeondong=emd, designated_date=designated)
            db.add(row)
        row.released_date = released
        row.note = note
        count += 1
    return count


def seed(db: Session) -> None:
    _validate_no_overlap(RULE_SETS)
    for data in RULE_SETS:
        _upsert_rule_set(db, data)
    _upsert_regulated_areas(db)
    db.commit()


def main() -> None:
    with SessionLocal() as db:
        seed(db)
        n_sets = len(db.scalars(select(TaxRuleSet)).all())
        n_areas = len(db.scalars(select(RegulatedArea)).all())
    print(f"시드 완료: 규칙 세트 {n_sets}개, 조정대상지역 {n_areas}건")


if __name__ == "__main__":
    main()
