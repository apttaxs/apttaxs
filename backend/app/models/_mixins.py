from datetime import UTC, datetime

from sqlalchemy import Integer, String
from sqlalchemy.engine import Dialect
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import TypeDecorator


def utc_now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class TimestampMixin:
    created_at: Mapped[str] = mapped_column(String, nullable=False, default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String, nullable=False, default=utc_now_iso, onupdate=utc_now_iso)


class IntBool(TypeDecorator[bool]):
    """INTEGER 0/1 컬럼을 파이썬 bool로 다룹니다 (db.md §0.1: 불리언은 INTEGER).

    SQLite는 True/False를 1/0으로 저장하지만, PostgreSQL은 integer 컬럼에 boolean을 넣으면 오류가 나므로
    저장할 때 int로 바꿉니다. 스키마(마이그레이션)는 그대로 INTEGER입니다.
    """

    impl = Integer
    cache_ok = True

    def process_bind_param(self, value: bool | int | None, dialect: Dialect) -> int | None:
        return None if value is None else int(bool(value))

    def process_result_value(self, value: int | None, dialect: Dialect) -> bool | None:
        return None if value is None else bool(value)
