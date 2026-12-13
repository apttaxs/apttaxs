"""Alembic 환경. DB URL과 메타데이터는 앱 설정에서 가져옵니다.

DB 선택 (우선순위 순)
  1. alembic -x url=<URL> upgrade head
  2. 코드에서 config.set_main_option("sqlalchemy.url", ...) (테스트용)
  3. app.config.settings.database_url — DATABASE_URL / APP_ENV 에 따라 SQLite 또는 PostgreSQL 자동 선택

SQLite는 ALTER TABLE 제약이 있어 batch 모드로, PostgreSQL은 일반 모드로 마이그레이션합니다.
"""

from logging.config import fileConfig

from sqlalchemy.engine import make_url

import app.models  # noqa: F401  (모든 테이블을 Base.metadata에 등록)
from alembic import context
from app.config import normalize_db_url, settings
from app.database import Base, make_engine

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def _db_url() -> str:
    # configparser 보간(%)에 비밀번호가 걸리지 않도록 URL은 main option에 넣지 않고 직접 넘깁니다.
    url = context.get_x_argument(as_dictionary=True).get("url") or config.get_main_option("sqlalchemy.url")
    return normalize_db_url(url) if url else settings.database_url


def _common_opts(url: str) -> dict[str, object]:
    is_sqlite = make_url(url).get_backend_name() == "sqlite"
    return {
        "target_metadata": target_metadata,
        "render_as_batch": is_sqlite,  # SQLite ALTER 제약 회피
        "compare_type": True,
    }


def run_migrations_offline() -> None:
    url = _db_url()
    context.configure(url=url, literal_binds=True, **_common_opts(url))
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    url = _db_url()
    connectable = make_engine(url)
    with connectable.connect() as connection:
        context.configure(connection=connection, **_common_opts(url))
        with context.begin_transaction():
            context.run_migrations()
    connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
