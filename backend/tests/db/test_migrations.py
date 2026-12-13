"""Alembic 마이그레이션 왕복 + 시드 (SQLite 항상, PostgreSQL은 TEST_POSTGRES_URL 이 있을 때만).

TEST_POSTGRES_URL=postgresql://user:pass@127.0.0.1/apttaxs_test pytest tests/db
(빈 테스트 전용 DB를 쓰세요. 테스트가 끝나면 테이블을 모두 지웁니다.)
"""

import os
from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy import inspect, select
from sqlalchemy.orm import Session

from alembic import command
from app.config import normalize_db_url
from app.database import make_engine
from app.models import RegulatedArea, SurchargeRule, TaxRuleSet
from app.seed.run import seed

BACKEND = Path(__file__).resolve().parents[2]
TABLES = {
    "tax_rule_set",
    "tax_rate_bracket",
    "short_term_rate",
    "surcharge_rule",
    "ltcg_deduction_rate",
    "tax_setting",
    "regulated_area",
    "calculation",
}


PG = os.environ.get("TEST_POSTGRES_URL")


@pytest.fixture(
    params=[
        "sqlite",
        pytest.param("postgresql", marks=pytest.mark.skipif(not PG, reason="TEST_POSTGRES_URL 없음")),
    ]
)
def db_url(request: pytest.FixtureRequest, tmp_path: Path) -> str:
    if request.param == "sqlite":
        return f"sqlite:///{(tmp_path / 'm.db').as_posix()}"
    return normalize_db_url(PG or "")


def _run(url: str, *args: str) -> None:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    getattr(command, args[0])(cfg, *args[1:])


def test_upgrade_seed_downgrade(db_url: str) -> None:
    _run(db_url, "upgrade", "head")
    engine = make_engine(db_url)
    try:
        assert set(inspect(engine).get_table_names()) >= TABLES

        with Session(engine) as db:
            seed(db)
            seed(db)  # 멱등
            assert len(db.scalars(select(TaxRuleSet)).all()) == 1
            assert len(db.scalars(select(RegulatedArea)).all()) == 9
            rule = db.scalars(select(SurchargeRule).where(SurchargeRule.code == "MULTI_HOUSE_2")).one()
            assert rule.requires_regulated_area is True
    finally:
        engine.dispose()

    _run(db_url, "downgrade", "base")
    engine = make_engine(db_url)
    try:
        assert not (TABLES & set(inspect(engine).get_table_names()))
    finally:
        engine.dispose()
