"""애플리케이션 설정 (.env → Settings).

데이터베이스 자동 선택 (우선순위 순)
  1. DATABASE_URL 이 있으면 그대로 사용 (sqlite:///…, postgresql://… 모두 가능)
  2. APP_ENV=production 이면 PostgreSQL — POSTGRES_HOST/PORT/DB/USER/PASSWORD 로 URL 조립
  3. 그 외(development, test)는 SQLite — backend/data/realtax.db

postgres:// · postgresql:// 는 psycopg(v3) 드라이버(postgresql+psycopg://)로 바꿔 씁니다.
"""

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL, make_url

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
DEFAULT_DB_PATH = BASE_DIR / "data" / "realtax.db"
DEFAULT_SQLITE_URL = f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"


class ConfigError(RuntimeError):
    pass


def normalize_db_url(url: str) -> str:
    """postgres:// · postgresql:// → postgresql+psycopg:// (드라이버를 명시한 URL은 그대로)."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    app_env: str = "development"
    cors_origins: str = "http://localhost:5173"

    # 직접 지정(최우선). 환경 변수 이름은 DATABASE_URL. 비워 두면 APP_ENV에 따라 자동 선택합니다.
    database_url_override: str | None = Field(default=None, validation_alias="DATABASE_URL")

    # APP_ENV=production 에서 쓰는 PostgreSQL 접속 정보
    postgres_host: str = "127.0.0.1"
    postgres_port: int = 5432
    postgres_db: str = "apttaxs"
    postgres_user: str = "apttaxs"
    postgres_password: str | None = None

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def database_url(self) -> str:
        if self.database_url_override:
            return normalize_db_url(self.database_url_override)
        if self.is_production:
            if not self.postgres_password:
                raise ConfigError(
                    "APP_ENV=production 에서는 PostgreSQL을 씁니다. "
                    "backend/.env 에 POSTGRES_PASSWORD(또는 DATABASE_URL)를 설정하세요."
                )
            return URL.create(
                "postgresql+psycopg",
                username=self.postgres_user,
                password=self.postgres_password,
                host=self.postgres_host,
                port=self.postgres_port,
                database=self.postgres_db,
            ).render_as_string(hide_password=False)
        return DEFAULT_SQLITE_URL

    @property
    def db_backend(self) -> str:
        """'sqlite' 또는 'postgresql'."""
        return make_url(self.database_url).get_backend_name()

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
