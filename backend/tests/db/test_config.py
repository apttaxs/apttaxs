"""DB 자동 선택 규칙 (app/config.py)."""

import pytest

from app.config import DEFAULT_SQLITE_URL, ConfigError, Settings, normalize_db_url


def make(**kw: object) -> Settings:
    return Settings(_env_file=None, **kw)  # type: ignore[call-arg]


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch: pytest.MonkeyPatch) -> None:
    for k in (
        "APP_ENV",
        "DATABASE_URL",
        "POSTGRES_HOST",
        "POSTGRES_PORT",
        "POSTGRES_DB",
        "POSTGRES_USER",
        "POSTGRES_PASSWORD",
    ):
        monkeypatch.delenv(k, raising=False)


def test_development_uses_sqlite() -> None:
    s = make()
    assert s.database_url == DEFAULT_SQLITE_URL
    assert s.db_backend == "sqlite"


def test_production_uses_postgres() -> None:
    s = make(app_env="production", postgres_password="p@ss/word")
    assert s.db_backend == "postgresql"
    assert s.database_url == "postgresql+psycopg://apttaxs:p%40ss%2Fword@127.0.0.1:5432/apttaxs"


def test_production_without_password_fails_loudly() -> None:
    with pytest.raises(ConfigError):
        _ = make(app_env="production").database_url


def test_database_url_env_overrides(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DATABASE_URL", "sqlite:////tmp/x.db")
    assert make().database_url == "sqlite:////tmp/x.db"


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("postgres://u:p@h/d", "postgresql+psycopg://u:p@h/d"),
        ("postgresql://u:p@h/d", "postgresql+psycopg://u:p@h/d"),
        ("postgresql+psycopg://u:p@h/d", "postgresql+psycopg://u:p@h/d"),
        ("sqlite:///a.db", "sqlite:///a.db"),
    ],
)
def test_normalize(raw: str, expected: str) -> None:
    assert normalize_db_url(raw) == expected
