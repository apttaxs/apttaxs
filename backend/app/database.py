"""DB 엔진/세션. URL에 따라 SQLite(로컬) 또는 PostgreSQL(운영) 엔진을 만듭니다 (config.py 참고).

SQLite는 연결마다 PRAGMA를 설정합니다 (db.md §1.2). PostgreSQL은 커넥션 풀 + pre_ping을 씁니다.
"""

from collections.abc import Iterator
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


class Base(DeclarativeBase):
    pass


def _ensure_sqlite_dir(url: str) -> None:
    if url.startswith("sqlite:///") and ":memory:" not in url:
        Path(url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)


def _set_sqlite_pragma(dbapi_connection: Any, _record: Any) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys = ON")
    cursor.execute("PRAGMA journal_mode = WAL")
    cursor.execute("PRAGMA busy_timeout = 5000")
    cursor.close()


def make_engine(url: str) -> Engine:
    """URL의 백엔드에 맞는 옵션으로 엔진을 만듭니다. Alembic·테스트도 이 함수를 씁니다."""
    if make_url(url).get_backend_name() == "sqlite":
        _ensure_sqlite_dir(url)
        eng = create_engine(url, connect_args={"check_same_thread": False})
        event.listen(eng, "connect", _set_sqlite_pragma)
        return eng
    return create_engine(url, pool_pre_ping=True, pool_size=5, max_overflow=5, pool_recycle=1800)


engine = make_engine(settings.database_url)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
