# RealTax — 데이터베이스 설계 명세서 (db.md)

> 관련 문서: [guide.md](./guide.md) · [backend.md](./backend.md) · [front.md](./front.md)

---

## 0. 현재 구현 현황 (2026-12-13 기준)

> 이 절은 **실제 마이그레이션과 운영 DB 기준**의 현황입니다. §1 이하는 최초 설계 명세입니다.

### 0.1 요약
| 항목 | 내용 |
|---|---|
| DBMS | **로컬: SQLite 3** `backend/data/realtax.db`(git 제외) · **운영: PostgreSQL 17** DB `apttaxs` |
| DB 선택 | `APP_ENV`에 따라 자동(`app/config.py`). `DATABASE_URL`이 있으면 최우선. guide.md §5.4 |
| 드라이버 | SQLite 내장 / `psycopg` 3 (`postgresql+psycopg://`) |
| 연결 설정 | SQLite: PRAGMA `foreign_keys=ON`, `journal_mode=WAL`, `busy_timeout=5000`. PostgreSQL: 커넥션 풀 + `pool_pre_ping` (`app/database.py` `make_engine`) |
| ORM | SQLAlchemy 2.x (`app/models/`) |
| 마이그레이션 | Alembic `0001_initial_schema` (head). 같은 리비전을 SQLite와 PostgreSQL에 모두 적용. SQLite만 batch 모드 |
| 시드 | `python -m app.seed.run` (데이터: `app/seed/data.py`) |
| 시각 컬럼 | `created_at`/`updated_at`는 UTC ISO 문자열(`YYYY-MM-DDTHH:MM:SSZ`, `TimestampMixin`) |
| 비율 컬럼 | TEXT(Decimal 문자열, 예: `"0.45"`) |
| 불리언 컬럼 | INTEGER 0/1. 모델은 `IntBool` 타입으로 파이썬 `bool` ↔ 0/1 변환(PostgreSQL은 integer 컬럼에 boolean을 넣을 수 없음) |

### 0.2 테이블과 운영 DB(PostgreSQL) 행 수
| 테이블 | 모델 | 행 수 | 주요 제약·인덱스 |
|---|---|---|---|
| `tax_rule_set` | `TaxRuleSet` | 1 | `effective_from` UNIQUE |
| `tax_rate_bracket` | `TaxRateBracket` | 8 | UNIQUE(`rule_set_id`, `sort_order`) |
| `short_term_rate` | `ShortTermRate` | 6 | CHECK `asset_group IN (HOUSING, PRESALE_RIGHT, GENERAL)`, IX(`rule_set_id`, `asset_group`) |
| `surcharge_rule` | `SurchargeRule` | 3 | CHECK `code IN (MULTI_HOUSE_2, MULTI_HOUSE_3, NON_BUSINESS_LAND)`, UNIQUE(`rule_set_id`, `code`) |
| `ltcg_deduction_rate` | `LtcgDeductionRate` | 30 | CHECK `table_type IN (GENERAL, ONE_HOUSE_HOLDING, ONE_HOUSE_RESIDENCE)`, IX(`rule_set_id`, `table_type`) |
| `tax_setting` | `TaxSetting` | 11 | CHECK `value_type IN (INT, DECIMAL, DATE, BOOL)`, UNIQUE(`rule_set_id`, `key`) |
| `regulated_area` | `RegulatedArea` | 9 | IX(`sido`, `sigungu`), IX(`designated_date`) |
| `calculation` | `Calculation` | 0 | FK `rule_set_id` → `tax_rule_set` (RESTRICT), IX `created_at DESC`, `asset_type`, `transfer_date` |

세율 하위 테이블 5개는 `tax_rule_set.id`를 FK로 참조하며 `ON DELETE CASCADE`입니다.

`calculation`이 0건인 이유: 이력 API가 아직 501입니다. 지금 운영 이력은 사용자 브라우저의 `localStorage`에만 저장됩니다(front.md §0).

### 0.3 시드 데이터 현황
- **규칙 세트**: 1건. `2023년 이후 양도분`(`effective_from = 2023-01-01`, `effective_to = NULL`)
- **tax_setting**:

| key | value |
|---|---|
| `HIGH_PRICE_THRESHOLD` | 1200000000 |
| `BASIC_DEDUCTION` | 2500000 |
| `LOCAL_TAX_RATE` | 0.10 |
| `UNREGISTERED_RATE` | 0.70 |
| `ONE_HOUSE_MIN_HOLDING_YEARS` | 2 |
| `ONE_HOUSE_MIN_RESIDENCE_YEARS` | 2 |
| `RESIDENCE_REQUIREMENT_FROM` | 2017-08-03 |
| `ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS` | 2 |
| `TEMP_TWO_HOUSE_DISPOSAL_YEARS` | 3 |
| `TEMP_TWO_HOUSE_MIN_GAP_YEARS` | 1 |
| `LTCG_MIN_HOLDING_YEARS` | 3 |

- **regulated_area** (9건):

| 시·도 | 시·군·구 | 지정일 | 해제일 |
|---|---|---|---|
| 서울특별시 | 강남구 | 2017-08-03 | — |
| 서울특별시 | 서초구 | 2017-08-03 | — |
| 서울특별시 | 송파구 | 2017-08-03 | — |
| 서울특별시 | 용산구 | 2017-08-03 | — |
| 서울특별시 | 마포구 | 2017-08-03 | 2023-01-05 |
| 서울특별시 | 마포구 | 2025-10-16 | — |
| 경기도 | 과천시 | 2017-08-03 | 2023-01-05 |
| 경기도 | 과천시 | 2025-10-16 | — |
| 경기도 | 성남시 분당구 | 2025-10-16 | — |

> ⚠️ 다주택 중과 한시 배제 종료일과 조정대상지역 목록은 **예시 값**입니다. 실제 고시와 대조한 뒤 운영에 쓰세요.
>
> 프론트 목업(`frontend/src/api/mock/data.ts`)에도 같은 데이터가 복사돼 있습니다. 시드를 바꾸면 목업도 같이 바꿔야 합니다.
>
> 취득세·보유세(재산세·종부세)와 2026 세제개편안 세율은 DB에 없고 **프론트 TS 엔진 안에 상수로** 들어 있습니다.

### 0.4 운영 DB 관리
- 배포(`scripts/deploy.sh`)할 때마다 `alembic upgrade head`와 `python -m app.seed.run`을 실행합니다.
- 2026-12-13에 운영 DB를 SQLite에서 PostgreSQL로 옮겼습니다. 이력(`calculation`)이 0건이라 데이터는 옮기지 않고, 마이그레이션과 시드로 다시 만들었습니다. 행 수가 SQLite와 같은 것을 확인했습니다.
- 운영 백업: `sudo -u postgres pg_dump -Fc apttaxs > apttaxs-YYYY-MM-DD.dump`, 복원: `pg_restore -d apttaxs …`
- 로컬 SQLite는 WAL 모드라 `realtax.db-wal`과 `realtax.db-shm` 파일이 함께 생깁니다. 백업은 §7을 따르세요(`sqlite3 .backup` 권장).
- 마이그레이션 테스트 `tests/db/test_migrations.py`: upgrade → 시드 2회(멱등) → downgrade
  - SQLite에서는 항상 실행합니다.
  - PostgreSQL에서는 `TEST_POSTGRES_URL`이 있을 때만 실행합니다(빈 테스트 DB 사용).

```bash
TEST_POSTGRES_URL=postgresql://apttaxs:<비밀번호>@127.0.0.1/apttaxs_test .venv/bin/python -m pytest tests/db
```

- 새 마이그레이션을 만들 때 주의할 점: 두 DB에서 모두 동작해야 합니다.
  - SQLite 전용 문법(PRAGMA, `AUTOINCREMENT` 직접 사용)과 PostgreSQL 전용 타입(JSONB, ARRAY)은 피합니다.
  - 꼭 필요하면 `op.get_bind().dialect.name`으로 분기합니다.

---

## 1. 개요

| 항목 | 내용 |
|---|---|
| DBMS | SQLite 3 |
| 파일 위치 | `backend/data/realtax.db` |
| 접근 방식 | SQLAlchemy 2.x ORM |
| 마이그레이션 | Alembic (`backend/alembic/versions/`) |
| 문자 인코딩 | UTF-8 |
| 시간대 | 모든 `created_at`/`updated_at`은 UTC ISO 8601 문자열로 저장 |

### 1.1 설계 원칙
1. **세법 데이터는 코드가 아니라 DB에 둡니다.** 세율·공제율·기준금액을 `tax_rule_set` 단위로 묶고, 시행일(`effective_from`)로 버전을 관리합니다.
2. **양도일 기준으로 세법을 고릅니다.** 계산할 때 `effective_from <= 양도일 < effective_to`(또는 `effective_to IS NULL`)인 규칙 세트를 사용합니다.
3. **계산 이력은 입력과 결과를 JSON으로 통째로 저장합니다.** 나중에 세법 데이터가 바뀌어도 과거 결과를 그대로 다시 보여줄 수 있게 하기 위해서입니다.
4. **금액은 INTEGER(원 단위), 비율은 TEXT(Decimal 문자열)로 저장합니다.** SQLite의 REAL(부동소수점)은 비율에 오차가 생길 수 있어서 쓰지 않습니다. ORM에서 `Decimal`로 변환합니다.

### 1.2 SQLite 설정
연결할 때마다 아래 PRAGMA를 실행합니다(SQLAlchemy `connect` 이벤트).
```sql
PRAGMA foreign_keys = ON;      -- 외래키 제약 활성화 (SQLite 기본값은 OFF)
PRAGMA journal_mode = WAL;     -- 읽기/쓰기 동시성 향상
PRAGMA busy_timeout = 5000;
```

---

## 2. ERD

```
┌────────────────────┐
│   tax_rule_set     │ 1
│────────────────────│────────┬──────────────┬──────────────┬──────────────┬──────────────┐
│ id (PK)            │        │              │              │              │              │
│ name               │        │ N            │ N            │ N            │ N            │ N
│ effective_from     │ ┌──────▼──────┐ ┌─────▼──────┐ ┌─────▼──────┐ ┌─────▼──────┐ ┌─────▼──────┐
│ effective_to       │ │tax_rate_    │ │short_term_ │ │surcharge_  │ │ltcg_       │ │tax_setting │
└─────────┬──────────┘ │bracket      │ │rate        │ │rule        │ │deduction_  │ │            │
          │            │(누진세율)    │ │(단기세율)   │ │(중과)      │ │rate(장특공) │ │(기준값)     │
          │ 1          └─────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘
          │
          │ N
┌─────────▼──────────┐          ┌────────────────────┐
│   calculation      │          │  regulated_area    │  (독립 테이블)
│   (계산 이력)       │          │  (조정대상지역)     │
└────────────────────┘          └────────────────────┘
```

---

## 3. 테이블 명세

### 3.1 `tax_rule_set` — 세법 규칙 세트(버전)

세법 개정 시점마다 행이 하나씩 생깁니다.

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK, AUTOINCREMENT | |
| name | TEXT | NOT NULL | 예: `2023년 귀속 이후 세율` |
| effective_from | TEXT | NOT NULL | 시행일(양도일 기준), `YYYY-MM-DD` |
| effective_to | TEXT | NULL | 종료일(이 날짜 **미포함**). NULL이면 현재 시행 중 |
| description | TEXT | NULL | 개정 요약 |
| source_url | TEXT | NULL | 근거(법령, 보도자료) 링크 |
| created_at | TEXT | NOT NULL | |
| updated_at | TEXT | NOT NULL | |

- 인덱스: `UNIQUE(effective_from)`
- 제약: 기간이 서로 겹치면 안 됩니다. DB 제약으로는 표현하기 어려우니 시드 스크립트와 서비스 레이어에서 검증합니다.

### 3.2 `tax_rate_bracket` — 기본 누진세율표

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK | |
| rule_set_id | INTEGER | FK → tax_rule_set.id, ON DELETE CASCADE | |
| lower_bound | INTEGER | NOT NULL | 과세표준 하한(초과), 원 |
| upper_bound | INTEGER | NULL | 과세표준 상한(이하), NULL이면 상한 없음 |
| rate | TEXT | NOT NULL | 세율, 예: `"0.15"` |
| progressive_deduction | INTEGER | NOT NULL | 누진공제액, 원 |
| sort_order | INTEGER | NOT NULL | 1부터 오름차순 |

- 인덱스: `UNIQUE(rule_set_id, sort_order)`
- 구간 판정: `lower_bound < 과세표준 <= upper_bound`
- 산출세액: `과세표준 × rate − progressive_deduction`

### 3.3 `short_term_rate` — 단기보유 세율

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK | |
| rule_set_id | INTEGER | FK, CASCADE | |
| asset_group | TEXT | NOT NULL, CHECK IN (`HOUSING`, `PRESALE_RIGHT`, `GENERAL`) | `HOUSING`=주택·조합원입주권, `PRESALE_RIGHT`=분양권, `GENERAL`=토지·건물 |
| min_months | INTEGER | NOT NULL | 보유기간 하한(이상), 개월 |
| max_months | INTEGER | NULL | 보유기간 상한(미만), 개월. NULL이면 상한 없음 |
| rate | TEXT | NOT NULL | 단일세율 |

- 인덱스: `INDEX(rule_set_id, asset_group)`
- 이 표에 해당하는 구간이 없으면 단기세율을 적용하지 않습니다(기본세율 적용).

### 3.4 `surcharge_rule` — 중과 규칙

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK | |
| rule_set_id | INTEGER | FK, CASCADE | |
| code | TEXT | NOT NULL, CHECK IN (`MULTI_HOUSE_2`, `MULTI_HOUSE_3`, `NON_BUSINESS_LAND`) | |
| additional_rate | TEXT | NOT NULL | 기본세율에 더하는 비율, 예: `"0.20"` |
| requires_regulated_area | INTEGER | NOT NULL, DEFAULT 0 | 1이면 양도 당시 조정대상지역일 때만 적용 |
| exclude_ltcg_deduction | INTEGER | NOT NULL, DEFAULT 0 | 1이면 중과 적용 시 장특공 배제 |
| suspended_from | TEXT | NULL | 한시 배제 시작일(양도일 기준, 포함) |
| suspended_to | TEXT | NULL | 한시 배제 종료일(포함) |
| note | TEXT | NULL | |

- 인덱스: `UNIQUE(rule_set_id, code)`
- 양도일이 `suspended_from ~ suspended_to` 안에 있으면 중과하지 않고, 장특공도 정상 적용합니다.

### 3.5 `ltcg_deduction_rate` — 장기보유특별공제율

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK | |
| rule_set_id | INTEGER | FK, CASCADE | |
| table_type | TEXT | NOT NULL, CHECK IN (`GENERAL`, `ONE_HOUSE_HOLDING`, `ONE_HOUSE_RESIDENCE`) | 일반 / 1세대1주택 보유분 / 1세대1주택 거주분 |
| min_years | INTEGER | NOT NULL | 기간 하한(이상), 년 |
| max_years | INTEGER | NULL | 기간 상한(미만), NULL이면 상한 없음 |
| rate | TEXT | NOT NULL | 공제율 |

- 인덱스: `INDEX(rule_set_id, table_type)`
- 1세대1주택 공제율 = `ONE_HOUSE_HOLDING`(보유기간) + `ONE_HOUSE_RESIDENCE`(거주기간), 최대 80%
- `ONE_HOUSE_RESIDENCE`의 2년 이상 3년 미만 구간(8%)은 **보유기간 3년 이상**일 때만 적용합니다(엔진에서 처리).

### 3.6 `tax_setting` — 기준값(키-값)

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK | |
| rule_set_id | INTEGER | FK, CASCADE | |
| key | TEXT | NOT NULL | 설정 키 |
| value | TEXT | NOT NULL | 값(문자열로 저장) |
| value_type | TEXT | NOT NULL, CHECK IN (`INT`, `DECIMAL`, `DATE`, `BOOL`) | 변환 타입 |
| description | TEXT | NULL | |

- 인덱스: `UNIQUE(rule_set_id, key)`

**필수 키 목록**

| key | value_type | 시드 값 | 설명 |
|---|---|---|---|
| `HIGH_PRICE_THRESHOLD` | INT | `1200000000` | 고가주택 기준 양도가액 |
| `BASIC_DEDUCTION` | INT | `2500000` | 양도소득 기본공제(연, 자산 그룹별) |
| `LOCAL_TAX_RATE` | DECIMAL | `0.10` | 지방소득세율(산출세액 대비) |
| `UNREGISTERED_RATE` | DECIMAL | `0.70` | 미등기 양도 세율 |
| `ONE_HOUSE_MIN_HOLDING_YEARS` | INT | `2` | 1세대1주택 비과세 보유요건 |
| `ONE_HOUSE_MIN_RESIDENCE_YEARS` | INT | `2` | 조정대상지역 취득 주택 거주요건 |
| `RESIDENCE_REQUIREMENT_FROM` | DATE | `2017-08-03` | 이 날짜 이후 조정대상지역에서 취득한 주택에 거주요건 적용 |
| `ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS` | INT | `2` | 1주택 장특공 특례 최소 거주기간 |
| `TEMP_TWO_HOUSE_DISPOSAL_YEARS` | INT | `3` | 일시적 2주택 종전주택 처분기한 |
| `TEMP_TWO_HOUSE_MIN_GAP_YEARS` | INT | `1` | 종전주택 취득 후 신규주택 취득까지 최소 기간 |
| `LTCG_MIN_HOLDING_YEARS` | INT | `3` | 장특공 최소 보유기간 |

### 3.7 `regulated_area` — 조정대상지역

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK | |
| sido | TEXT | NOT NULL | 시·도, 예: `서울특별시` |
| sigungu | TEXT | NOT NULL | 시·군·구, 예: `강남구`, `성남시 분당구` |
| eupmyeondong | TEXT | NULL | 읍·면·동 단위로 지정된 경우만 |
| designated_date | TEXT | NOT NULL | 지정일(효력 발생일, 포함) |
| released_date | TEXT | NULL | 해제일(이 날짜부터 해제). NULL이면 지정 유지 |
| note | TEXT | NULL | 근거 고시 |

- 인덱스: `INDEX(sido, sigungu)`, `INDEX(designated_date)`
- 같은 지역이 지정 → 해제 → 재지정될 수 있으므로 **기간마다 행을 따로** 둡니다.
- 판정: `designated_date <= 기준일 AND (released_date IS NULL OR 기준일 < released_date)`

### 3.8 `calculation` — 계산 이력

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | INTEGER | PK | |
| title | TEXT | NOT NULL | 사용자가 정한 이름. 기본값 `"{자산종류} {양도일}"` |
| memo | TEXT | NULL | |
| asset_type | TEXT | NOT NULL | 검색·필터용 |
| acquisition_date | TEXT | NOT NULL | 목록 표시용 |
| transfer_date | TEXT | NOT NULL | 목록 표시용 |
| transfer_price | INTEGER | NOT NULL | 목록 표시용 |
| is_tax_exempt | INTEGER | NOT NULL | 0/1 |
| total_tax | INTEGER | NOT NULL | 총 납부세액(양도세+지방세) |
| rule_set_id | INTEGER | FK → tax_rule_set.id, ON DELETE RESTRICT | 적용한 세법 버전 |
| engine_version | TEXT | NOT NULL | 계산 엔진 버전, 예: `1.0.0` |
| input_json | TEXT | NOT NULL | 요청 본문 전체(JSON) |
| result_json | TEXT | NOT NULL | 응답 본문 전체(JSON) |
| created_at | TEXT | NOT NULL | |
| updated_at | TEXT | NOT NULL | |

- 인덱스: `INDEX(created_at DESC)`, `INDEX(asset_type)`, `INDEX(transfer_date)`
- `input_json`과 `result_json`은 각각 `backend.md`의 `CalculationRequest`, `CalculationResult` 스키마를 그대로 직렬화합니다.

---

## 4. DDL

Alembic 초기 마이그레이션은 아래 DDL과 같은 결과를 내야 합니다.

```sql
CREATE TABLE tax_rule_set (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    effective_from  TEXT NOT NULL UNIQUE,
    effective_to    TEXT,
    description     TEXT,
    source_url      TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
);

CREATE TABLE tax_rate_bracket (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_set_id            INTEGER NOT NULL REFERENCES tax_rule_set(id) ON DELETE CASCADE,
    lower_bound            INTEGER NOT NULL,
    upper_bound            INTEGER,
    rate                   TEXT NOT NULL,
    progressive_deduction  INTEGER NOT NULL,
    sort_order             INTEGER NOT NULL,
    UNIQUE (rule_set_id, sort_order)
);

CREATE TABLE short_term_rate (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_set_id  INTEGER NOT NULL REFERENCES tax_rule_set(id) ON DELETE CASCADE,
    asset_group  TEXT NOT NULL CHECK (asset_group IN ('HOUSING','PRESALE_RIGHT','GENERAL')),
    min_months   INTEGER NOT NULL,
    max_months   INTEGER,
    rate         TEXT NOT NULL
);
CREATE INDEX ix_short_term_rate_group ON short_term_rate(rule_set_id, asset_group);

CREATE TABLE surcharge_rule (
    id                       INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_set_id              INTEGER NOT NULL REFERENCES tax_rule_set(id) ON DELETE CASCADE,
    code                     TEXT NOT NULL CHECK (code IN ('MULTI_HOUSE_2','MULTI_HOUSE_3','NON_BUSINESS_LAND')),
    additional_rate          TEXT NOT NULL,
    requires_regulated_area  INTEGER NOT NULL DEFAULT 0,
    exclude_ltcg_deduction   INTEGER NOT NULL DEFAULT 0,
    suspended_from           TEXT,
    suspended_to             TEXT,
    note                     TEXT,
    UNIQUE (rule_set_id, code)
);

CREATE TABLE ltcg_deduction_rate (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_set_id  INTEGER NOT NULL REFERENCES tax_rule_set(id) ON DELETE CASCADE,
    table_type   TEXT NOT NULL CHECK (table_type IN ('GENERAL','ONE_HOUSE_HOLDING','ONE_HOUSE_RESIDENCE')),
    min_years    INTEGER NOT NULL,
    max_years    INTEGER,
    rate         TEXT NOT NULL
);
CREATE INDEX ix_ltcg_type ON ltcg_deduction_rate(rule_set_id, table_type);

CREATE TABLE tax_setting (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_set_id  INTEGER NOT NULL REFERENCES tax_rule_set(id) ON DELETE CASCADE,
    key          TEXT NOT NULL,
    value        TEXT NOT NULL,
    value_type   TEXT NOT NULL CHECK (value_type IN ('INT','DECIMAL','DATE','BOOL')),
    description  TEXT,
    UNIQUE (rule_set_id, key)
);

CREATE TABLE regulated_area (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    sido             TEXT NOT NULL,
    sigungu          TEXT NOT NULL,
    eupmyeondong     TEXT,
    designated_date  TEXT NOT NULL,
    released_date    TEXT,
    note             TEXT
);
CREATE INDEX ix_regulated_area_region ON regulated_area(sido, sigungu);
CREATE INDEX ix_regulated_area_date ON regulated_area(designated_date);

CREATE TABLE calculation (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    title             TEXT NOT NULL,
    memo              TEXT,
    asset_type        TEXT NOT NULL,
    acquisition_date  TEXT NOT NULL,
    transfer_date     TEXT NOT NULL,
    transfer_price    INTEGER NOT NULL,
    is_tax_exempt     INTEGER NOT NULL DEFAULT 0,
    total_tax         INTEGER NOT NULL,
    rule_set_id       INTEGER NOT NULL REFERENCES tax_rule_set(id) ON DELETE RESTRICT,
    engine_version    TEXT NOT NULL,
    input_json        TEXT NOT NULL,
    result_json       TEXT NOT NULL,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL
);
CREATE INDEX ix_calculation_created ON calculation(created_at DESC);
CREATE INDEX ix_calculation_asset ON calculation(asset_type);
CREATE INDEX ix_calculation_transfer ON calculation(transfer_date);
```

---

## 5. 초기 데이터(시드)

시드 스크립트: `backend/app/seed/run.py`. 여러 번 실행해도 같은 결과가 나와야 합니다(멱등성, `effective_from` 기준 upsert).

> ⚠️ **아래 값은 문서 작성 시점의 정보입니다. 개발을 시작하기 전에 국세청·국가법령정보센터에서 반드시 다시 확인하세요.** 특히 중과 한시 배제 기간과 조정대상지역은 자주 바뀝니다.

### 5.1 규칙 세트
| id | name | effective_from | effective_to |
|---|---|---|---|
| 1 | 2023년 이후 양도분 | 2023-01-01 | NULL |

> 2022년 이전 양도분까지 지원하려면, 그 시기의 누진세율표(과세표준 구간이 다름)로 규칙 세트를 추가합니다.

### 5.2 기본 누진세율 (rule_set_id = 1)
| sort | 과세표준 초과 | 이하 | 세율 | 누진공제 |
|---|---|---|---|---|
| 1 | 0 | 14,000,000 | 6% | 0 |
| 2 | 14,000,000 | 50,000,000 | 15% | 1,260,000 |
| 3 | 50,000,000 | 88,000,000 | 24% | 5,760,000 |
| 4 | 88,000,000 | 150,000,000 | 35% | 15,440,000 |
| 5 | 150,000,000 | 300,000,000 | 38% | 19,940,000 |
| 6 | 300,000,000 | 500,000,000 | 40% | 25,940,000 |
| 7 | 500,000,000 | 1,000,000,000 | 42% | 35,940,000 |
| 8 | 1,000,000,000 | (없음) | 45% | 65,940,000 |

### 5.3 단기보유 세율
| asset_group | min_months | max_months | rate |
|---|---|---|---|
| HOUSING | 0 | 12 | 0.70 |
| HOUSING | 12 | 24 | 0.60 |
| PRESALE_RIGHT | 0 | 12 | 0.70 |
| PRESALE_RIGHT | 12 | NULL | 0.60 |
| GENERAL | 0 | 12 | 0.50 |
| GENERAL | 12 | 24 | 0.40 |

### 5.4 중과 규칙
| code | additional_rate | requires_regulated_area | exclude_ltcg_deduction | suspended_from | suspended_to |
|---|---|---|---|---|---|
| MULTI_HOUSE_2 | 0.20 | 1 | 1 | 2022-05-10 | 2026-05-09 ⚠️확인 필요 |
| MULTI_HOUSE_3 | 0.30 | 1 | 1 | 2022-05-10 | 2026-05-09 ⚠️확인 필요 |
| NON_BUSINESS_LAND | 0.10 | 0 | 0 | NULL | NULL |

> 다주택자 중과 한시 배제는 지금까지 1년 단위로 연장돼 왔습니다. 연장되거나 끝나면 `suspended_to`만 고치면 됩니다.

### 5.5 장기보유특별공제율

**GENERAL (일반, 보유기간 기준)**: 3년 이상부터 1년마다 2%p씩, 15년 이상 30%

| min_years | max_years | rate |
|---|---|---|
| 3 | 4 | 0.06 |
| 4 | 5 | 0.08 |
| 5 | 6 | 0.10 |
| 6 | 7 | 0.12 |
| 7 | 8 | 0.14 |
| 8 | 9 | 0.16 |
| 9 | 10 | 0.18 |
| 10 | 11 | 0.20 |
| 11 | 12 | 0.22 |
| 12 | 13 | 0.24 |
| 13 | 14 | 0.26 |
| 14 | 15 | 0.28 |
| 15 | NULL | 0.30 |

**ONE_HOUSE_HOLDING (1세대1주택, 보유기간)**: 3년 이상부터 1년마다 4%p씩, 10년 이상 40%

| min_years | max_years | rate |
|---|---|---|
| 3 | 4 | 0.12 |
| 4 | 5 | 0.16 |
| 5 | 6 | 0.20 |
| 6 | 7 | 0.24 |
| 7 | 8 | 0.28 |
| 8 | 9 | 0.32 |
| 9 | 10 | 0.36 |
| 10 | NULL | 0.40 |

**ONE_HOUSE_RESIDENCE (1세대1주택, 거주기간)**

| min_years | max_years | rate | 비고 |
|---|---|---|---|
| 2 | 3 | 0.08 | 보유기간 3년 이상인 경우만 |
| 3 | 4 | 0.12 | |
| 4 | 5 | 0.16 | |
| 5 | 6 | 0.20 | |
| 6 | 7 | 0.24 | |
| 7 | 8 | 0.28 | |
| 8 | 9 | 0.32 | |
| 9 | 10 | 0.36 | |
| 10 | NULL | 0.40 | |

### 5.6 tax_setting
§3.6의 "필수 키 목록" 표의 시드 값을 그대로 넣습니다.

### 5.7 조정대상지역 (예시 — 전체 목록은 시드 파일에서 관리)

| sido | sigungu | designated_date | released_date | note |
|---|---|---|---|---|
| 서울특별시 | 강남구 | 2017-08-03 | NULL | 계속 지정 |
| 서울특별시 | 서초구 | 2017-08-03 | NULL | 계속 지정 |
| 서울특별시 | 송파구 | 2017-08-03 | NULL | 계속 지정 |
| 서울특별시 | 용산구 | 2017-08-03 | NULL | 계속 지정 |
| 서울특별시 | 마포구 | 2017-08-03 | 2023-01-05 | 1차 지정 기간 |
| 서울특별시 | 마포구 | 2025-10-16 | NULL | 재지정 |
| 경기도 | 과천시 | 2017-08-03 | 2023-01-05 | |
| 경기도 | 과천시 | 2025-10-16 | NULL | 재지정 |
| 경기도 | 성남시 분당구 | 2025-10-16 | NULL | |
| … | … | … | … | |

> ⚠️ 위 날짜는 예시입니다. 국토교통부 고시(지정·해제 공고)를 보고 전국 지정 이력을 정확히 입력해야 합니다. 지정 이력이 정확하지 않으면 거주요건 판정과 중과 판정이 틀어집니다. 그래서 **사용자가 화면에서 조정대상지역 여부를 직접 고칠 수 있게** 합니다(front.md 참고).

---

## 6. 주요 조회 쿼리

**양도일에 맞는 규칙 세트 찾기**
```sql
SELECT * FROM tax_rule_set
WHERE effective_from <= :transfer_date
  AND (effective_to IS NULL OR :transfer_date < effective_to)
ORDER BY effective_from DESC
LIMIT 1;
```

**특정 날짜에 조정대상지역인지 확인**
```sql
SELECT EXISTS (
  SELECT 1 FROM regulated_area
  WHERE sido = :sido AND sigungu = :sigungu
    AND (eupmyeondong IS NULL OR eupmyeondong = :eupmyeondong)
    AND designated_date <= :base_date
    AND (released_date IS NULL OR :base_date < released_date)
);
```

**계산 이력 목록(페이지네이션)**
```sql
SELECT id, title, asset_type, transfer_date, transfer_price, is_tax_exempt, total_tax, created_at
FROM calculation
WHERE (:asset_type IS NULL OR asset_type = :asset_type)
ORDER BY created_at DESC
LIMIT :size OFFSET :offset;
```

---

## 7. 백업·운영

- SQLite 파일 하나만 복사하면 백업이 끝납니다. 실행 중에 백업하려면 `sqlite3 realtax.db ".backup backup.db"`를 사용합니다(WAL 모드라서 파일을 그냥 복사하면 안 됨).
- `backend/data/*.db`, `*.db-wal`, `*.db-shm`은 git에 올리지 않습니다.
- 테스트할 때는 `sqlite:///:memory:`나 임시 파일 DB를 쓰고, 테스트마다 시드를 다시 넣습니다.
