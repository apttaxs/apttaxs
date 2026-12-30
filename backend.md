# RealTax — 백엔드 개발 요청 명세서 (backend.md)

> 관련 문서: [guide.md](./guide.md) · [db.md](./db.md) · [front.md](./front.md)

---

## 0. 현재 구현 현황 (2026-12-13 기준)

> 이 절은 **실제 코드와 운영 서버 기준**의 현황입니다. §1 이하는 최초 설계 명세입니다.

### 0.1 요약
| 영역 | 상태 |
|---|---|
| 앱 골격(`app/main.py`) | ✅ CORS, 공통 예외 핸들러, 요청 로깅 미들웨어, `/api/v1` 라우터 |
| 계산 엔진(`app/services/tax/`) | ✅ `ENGINE_VERSION = "1.0.0"`. TC-01~15 통과 |
| DB 모델·마이그레이션·시드 | ✅ (db.md §0 참고) |
| `calculation_service.py` / `repositories/` | 🚧 비어 있음(TODO M3) |
| API 엔드포인트 | 🚧 `/health`만 동작하고 나머지는 **501 `NOT_IMPLEMENTED`** |
| 테스트 | ✅ pytest 56개 통과(엔진 단위 테스트 + API 뼈대 + DB 설정·마이그레이션. PostgreSQL 1개는 `TEST_POSTGRES_URL` 필요) |

### 0.2 엔드포인트 현황 (접두어 `/api/v1`)
| 메서드 | 경로 | 파일 | 상태 |
|---|---|---|---|
| GET | `/health` | `health.py` | ✅ `{"status":"ok","db":"ok"}`. DB에 `SELECT 1`로 확인 |
| POST | `/calculations/preview` | `calculations.py` | 501 |
| POST | `/calculations` | 〃 | 501 |
| GET | `/calculations?page&size&asset_type&q` | 〃 | 501 |
| GET | `/calculations/{id}` | 〃 | 501 |
| PATCH | `/calculations/{id}` | 〃 | 501 |
| DELETE | `/calculations/{id}` | 〃 | 501 |
| GET | `/tax-rules` | `tax_rules.py` | 501 |
| GET | `/tax-rules/current?date=` | 〃 | 501 |
| GET | `/regulated-areas/regions` | `regulated_areas.py` | 501 |
| GET | `/regulated-areas/check?sido&sigungu&date=` | 〃 | 501 |

요청과 응답 스키마(`app/schemas/calculation.py`, `enums.py`)는 정의돼 있어서 Swagger(`/docs`, 개발 환경만)에서 확인할 수 있습니다. 운영 프론트는 이 API 대신 브라우저 목업 API를 씁니다(front.md §0).

### 0.3 오류 형식 (`app/errors.py`)
- 모든 오류는 `{"error": {"code", "message", "details"}}` 형식으로 응답합니다.
  - `AppError` → 지정한 상태 코드
  - `NotImplementedYet` → 501
  - 검증 오류 → 422 `VALIDATION_ERROR`. `details[].field`에 필드 경로가 들어갑니다
  - 404 → `NOT_FOUND`

### 0.4 설정 (`app/config.py`, `backend/.env`)
| 변수 | 기본값 | 운영값 |
|---|---|---|
| `DATABASE_URL` | (비움) | 비움. 넣으면 최우선 |
| `POSTGRES_HOST`/`PORT`/`DB`/`USER` | `127.0.0.1`/`5432`/`apttaxs`/`apttaxs` | 기본값 |
| `POSTGRES_PASSWORD` | 없음 | 설정함(`backend/.env`, chmod 600, git 제외) |
| `CORS_ORIGINS` | `http://localhost:5173` | 운영 도메인 |
| `APP_ENV` | `development` | `production`(`/docs`, `/redoc` 비활성화, **PostgreSQL 자동 선택**) |

DB 선택 규칙: `DATABASE_URL` → `APP_ENV=production`이면 PostgreSQL → 그 외 SQLite (guide.md §5.4).
`app/database.py`의 `make_engine(url)`이 백엔드별 옵션을 정합니다.
- SQLite: `check_same_thread=False`와 PRAGMA
- PostgreSQL: 풀 5+5, `pool_pre_ping`, `pool_recycle=1800`

Alembic `env.py`도 같은 함수를 쓰며, SQLite에서만 batch 모드를 켭니다.

### 0.5 운영 서버 구성 (AWS EC2, Amazon Linux 2023)
```
브라우저 ──HTTPS──▶ nginx (:443, Let's Encrypt)
                     ├─ /            → /var/www/apttaxs/frontend/dist (페이지별 index.html, 없는 주소는 404.html)
                     ├─ /assets/     → 1년 immutable 캐시
                     └─ /api/        → 127.0.0.1:8000 (upstream apttaxs_backend, keepalive)
                                        └─ gunicorn + UvicornWorker × 2  (apttaxs-backend.service)
                                             └─ PostgreSQL 17 127.0.0.1:5432 / DB apttaxs (postgresql.service)
```
- **nginx** `/etc/nginx/conf.d/apttaxs.conf`
  - `apttaxs.com`과 `www.apttaxs.com`을 받고, www와 http(80)는 `https://apttaxs.com`으로 301 리다이렉트합니다.
  - 보안 헤더: HSTS, `nosniff`, `X-Frame-Options SAMEORIGIN`, `Referrer-Policy`
  - gzip, `client_max_body_size 1m`, `proxy_read_timeout 30s`
  - `index.html`은 `no-cache`
- **SSL**: certbot(`python3-certbot-nginx`)이 인증서를 관리합니다. 경로는 `/etc/letsencrypt/live/apttaxs.com/`입니다.
- **systemd** `/etc/systemd/system/apttaxs-backend.service`
  - `User=ec2-user`, `WorkingDirectory=/var/www/apttaxs/backend`
  - `gunicorn app.main:app --worker-class uvicorn.workers.UvicornWorker --workers 2 --bind 127.0.0.1:8000 --timeout 30`
  - `Restart=always`
  - drop-in `apttaxs-backend.service.d/postgresql.conf`: `After=`/`Wants=postgresql.service`
- **PostgreSQL 17** `/var/lib/pgsql/data`
  - localhost만 수신하고, `127.0.0.1`·`::1` 접속은 scram-sha-256 비밀번호 인증
  - 역할 `apttaxs`, DB `apttaxs`(운영)와 `apttaxs_test`(마이그레이션 테스트)
- **배포 스크립트**: 저장소 루트 `deploy.sh`(guide.md §9 참고). `scripts/deploy.sh`는 SSH 배포 키 진입점(래퍼)
- **런타임**: Python 3.11, Node.js 18(빌드용), PostgreSQL 17

### 0.6 다음 작업 (M3)
1. `repositories/`: 규칙 세트(양도일 기준), 조정대상지역, 계산 이력 CRUD
2. `calculation_service.py`: 규칙 로딩 → `engine` 호출 → 저장(`input_json`·`result_json`·`engine_version`·`rule_set_id`)
3. 각 라우터에서 501을 실제 구현으로 바꾸고, §7 API 통합 테스트 작성
4. 완료되면 `frontend/.env.production`의 `VITE_API_MOCK=false`로 바꾸고 `main`에 푸시(자동 배포)
5. 취득세·보유세는 지금 프론트 전용입니다. 서버 계산이 필요하면 엔진과 API를 새로 설계해야 합니다

---

## 1. 개요

| 항목 | 내용 |
|---|---|
| 프레임워크 | FastAPI (Python 3.11 이상) |
| 검증 | Pydantic v2 |
| ORM | SQLAlchemy 2.x + Alembic |
| DB | SQLite (`db.md` 참고) |
| 서버 | uvicorn, 포트 8000 |
| API 접두어 | `/api/v1` |
| 인증 | 1차 버전 없음(로컬 단일 사용자) |
| 엔진 버전 | `ENGINE_VERSION = "1.0.0"` (계산 결과에 함께 기록) |

### 1.1 레이어 구조

```
app/
├── main.py                 # FastAPI 앱, CORS, 예외 핸들러, 라우터 등록
├── config.py               # pydantic-settings로 .env 읽기
├── database.py             # engine, SessionLocal, PRAGMA 설정, get_db 의존성
├── api/v1/
│   ├── calculations.py     # 계산·이력
│   ├── tax_rules.py        # 세율 안내
│   ├── regulated_areas.py  # 조정대상지역
│   └── health.py
├── schemas/                # Pydantic 요청/응답 모델
├── models/                 # SQLAlchemy 모델 (db.md §3)
├── repositories/           # DB 조회 (규칙 세트 로딩, 이력 CRUD)
├── services/
│   ├── calculation_service.py   # 규칙 로딩 → 엔진 호출 → 저장
│   └── tax/                     # ★ 계산 엔진 (DB 의존성 없음)
│       ├── rules.py             # TaxRules 데이터클래스 (DB 값을 담는 그릇)
│       ├── period.py            # 보유·거주기간 계산
│       ├── exemption.py         # 1세대1주택 비과세 / 고가주택 안분
│       ├── ltcg.py              # 장기보유특별공제
│       ├── rate.py              # 세율 판정·비교과세
│       ├── engine.py            # 전체 파이프라인 조립
│       └── rounding.py          # 절사 규칙
└── seed/run.py             # 초기 데이터 (db.md §5)
```

- **계산 엔진(`services/tax`)은 DB, FastAPI, Pydantic 요청 모델을 import하지 않습니다.** 입력은 엔진 전용 dataclass(`TaxInput`)와 `TaxRules`로 받고, 결과는 `TaxResult` dataclass로 돌려줍니다. 그래야 단위 테스트가 쉽고, 세법 데이터를 바꿔 끼우기 쉽습니다.

---

## 2. 열거형(Enum)

| Enum | 값 | 한글 라벨(프론트 매핑용) |
|---|---|---|
| `AssetType` | `HOUSE` | 주택 |
| | `OCCUPANCY_RIGHT` | 조합원입주권 |
| | `PRESALE_RIGHT` | 분양권 |
| | `LAND` | 토지 |
| | `BUILDING` | 건물(상가·오피스텔 등 주택 외) |
| `AcquisitionCause` | `PURCHASE` | 매매 |
| | `NEW_BUILD` | 신축·분양 |
| | `INHERITANCE` | 상속 |
| | `GIFT` | 증여 |
| `ExemptionType` | `NONE` | 해당 없음 |
| | `ONE_HOUSE_FULL` | 1세대1주택 전액 비과세 |
| | `ONE_HOUSE_HIGH_PRICE` | 1세대1주택 고가주택(12억 초과분만 과세) |
| `RateType` | `PROGRESSIVE` | 기본세율 |
| | `PROGRESSIVE_SURCHARGE` | 기본세율 + 중과 |
| | `SHORT_TERM` | 단기보유 세율 |
| | `UNREGISTERED` | 미등기 세율 |

자산 그룹 매핑(단기세율 조회용):
- `HOUSE`, `OCCUPANCY_RIGHT` → `HOUSING`
- `PRESALE_RIGHT` → `PRESALE_RIGHT`
- `LAND`, `BUILDING` → `GENERAL`

---

## 3. API 명세

### 3.1 엔드포인트 목록

| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/api/v1/calculations/preview` | 계산만 하고 저장하지 않음 |
| POST | `/api/v1/calculations` | 계산하고 이력에 저장 |
| GET | `/api/v1/calculations` | 이력 목록(페이지네이션) |
| GET | `/api/v1/calculations/{id}` | 이력 상세(입력 + 결과) |
| PATCH | `/api/v1/calculations/{id}` | 제목·메모 수정 |
| DELETE | `/api/v1/calculations/{id}` | 이력 삭제 |
| GET | `/api/v1/tax-rules` | 규칙 세트 목록 |
| GET | `/api/v1/tax-rules/current?date=YYYY-MM-DD` | 해당 날짜에 적용되는 세율·공제율 전체(date 생략 시 오늘) |
| GET | `/api/v1/regulated-areas/regions` | 시·도 / 시·군·구 목록(드롭다운용) |
| GET | `/api/v1/regulated-areas/check?sido=&sigungu=&date=` | 해당 날짜에 조정대상지역인지 확인 |
| GET | `/api/v1/health` | 상태 확인 `{"status":"ok","db":"ok"}` |

### 3.2 계산 요청 — `CalculationRequest`

`POST /calculations/preview`는 이 객체를 그대로 받습니다.
`POST /calculations`는 `{ "title": str | null, "memo": str | null, "input": CalculationRequest }`를 받습니다.

| 필드 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| asset_type | AssetType | ✅ | | 자산 종류 |
| acquisition_cause | AcquisitionCause | ✅ | | 취득 원인 |
| acquisition_date | date | ✅ | | 취득일(잔금일과 등기접수일 중 빠른 날) |
| transfer_date | date | ✅ | | 양도일(잔금일과 등기접수일 중 빠른 날) |
| decedent_acquisition_date | date | 상속 시 | null | 피상속인 취득일(상속 자산의 **세율** 판정용 보유기간 계산에 사용) |
| acquisition_price | int | ✅ | | 취득가액(원, 전체 금액) |
| transfer_price | int | ✅ | | 양도가액(원, 전체 금액) |
| expenses | Expenses | | 모두 0 | 필요경비 항목(아래) |
| ownership_ratio | Decimal | | `100` | 본인 지분율(%), 0 초과 100 이하 |
| house_count | int | HOUSE일 때 ✅ | 1 | 양도일 현재 **세대** 보유 주택 수(양도 주택 포함, 조합원입주권·분양권 포함) |
| is_regulated_at_acquisition | bool | HOUSE일 때 | false | 취득 당시 조정대상지역 여부 |
| is_regulated_at_transfer | bool | HOUSE일 때 | false | 양도 당시 조정대상지역 여부 |
| residence_months | int | | 0 | 양도 주택에서 실제 거주한 기간(개월, 합산) |
| is_temporary_two_house | bool | | false | 일시적 2주택 비과세 특례 적용 요청 |
| new_house_acquisition_date | date | 위가 true면 ✅ | null | 신규 주택 취득일 |
| surcharge_excluded | bool | | false | 중과 배제 주택(지방 저가주택 등)이라 사용자가 직접 표시 |
| is_non_business_land | bool | LAND일 때 | false | 비사업용 토지 여부 |
| is_unregistered | bool | | false | 미등기 양도 여부 |
| remaining_basic_deduction | int | | 2,500,000 | 올해 남은 기본공제액(같은 해 다른 양도로 이미 쓴 경우 차감해서 입력) |

**`Expenses`** (모두 int, 원, 기본값 0, 0 이상)

| 필드 | 설명 |
|---|---|
| acquisition_tax | 취득세(지방교육세·농특세 포함) |
| brokerage_fee | 중개수수료(취득·양도 모두) |
| legal_fee | 법무사·세무사 수수료 |
| capital_expenditure | 자본적 지출(확장, 샷시, 보일러 교체 등. 도배·장판 같은 수익적 지출은 제외) |
| other | 기타 증빙 가능한 경비 |

**검증 규칙**(실패 시 422, 메시지는 한글)

| # | 규칙 | 메시지 예 |
|---|---|---|
| V1 | `transfer_date > acquisition_date` | 양도일은 취득일보다 뒤여야 합니다. |
| V2 | `acquisition_price >= 0`, `transfer_price > 0` | 양도가액은 0보다 커야 합니다. |
| V3 | 금액 상한 1조 원(1e12) | 금액이 너무 큽니다. |
| V4 | `0 < ownership_ratio <= 100` | 지분율은 0 초과 100 이하로 입력하세요. |
| V5 | `asset_type == HOUSE`이면 `house_count >= 1` | 보유 주택 수는 1 이상이어야 합니다. |
| V6 | `residence_months <= 보유개월수` | 거주기간이 보유기간보다 깁니다. |
| V7 | `is_temporary_two_house`이면 `house_count == 2`이고 `new_house_acquisition_date` 필수 | 일시적 2주택은 보유 주택 수가 2여야 합니다. |
| V8 | `INHERITANCE`이면 `decedent_acquisition_date` 권장. 없으면 경고만 하고 상속개시일(취득일)로 계산 | — |
| V9 | `decedent_acquisition_date <= acquisition_date` | 피상속인 취득일은 상속일보다 앞서야 합니다. |
| V10 | `is_non_business_land`는 `asset_type == LAND`일 때만 true 가능 | 비사업용 토지는 토지에만 해당합니다. |

### 3.3 계산 응답 — `CalculationResult`

```jsonc
{
  "calculation_id": 12,                 // 저장한 경우만, preview는 null
  "engine_version": "1.0.0",
  "rule_set": { "id": 1, "name": "2023년 이후 양도분", "effective_from": "2023-01-01" },

  "summary": {
    "is_tax_exempt": false,
    "exemption_type": "ONE_HOUSE_HIGH_PRICE",
    "transfer_gain": 880000000,          // 양도차익(전체)
    "taxable_gain": 176000000,           // 과세대상 양도차익(고가주택 안분·지분 반영 후)
    "ltcg_deduction_rate": "0.80",
    "ltcg_deduction": 140800000,         // 장기보유특별공제액
    "transfer_income": 35200000,         // 양도소득금액
    "basic_deduction": 2500000,
    "tax_base": 32700000,                // 과세표준
    "applied_rate_type": "PROGRESSIVE",
    "applied_rate_label": "기본세율 15% (누진공제 1,260,000원)",
    "capital_gains_tax": 3645000,        // 양도소득세 산출세액
    "local_income_tax": 364500,          // 지방소득세
    "total_tax": 4009500,                // 총 납부세액
    "effective_tax_rate": "0.46",        // total_tax / transfer_gain × 100 (%, 소수 둘째자리)
    "filing_deadline": "2026-06-30"      // 예정신고 기한
  },

  "periods": {
    "holding_years": 10,                 // 장특공·비과세 판정용
    "holding_months": 121,
    "rate_holding_months": 121,          // 세율 판정용(상속 시 피상속인 취득일부터)
    "residence_years": 10
  },

  "steps": [
    {
      "code": "TRANSFER_GAIN",
      "title": "양도차익",
      "formula": "양도가액 1,500,000,000 − 취득가액 600,000,000 − 필요경비 20,000,000",
      "amount": 880000000,
      "note": null
    }
    // ... §4.2의 단계 순서대로
  ],

  "rate_comparison": [
    { "rate_type": "PROGRESSIVE", "label": "기본세율 15%", "tax": 3645000, "applied": true }
  ],

  "warnings": [
    "조정대상지역 여부는 사용자 입력값 기준입니다."
  ],
  "disclaimer": "본 계산 결과는 참고용이며 실제 세액과 다를 수 있습니다. 정확한 신고는 세무 전문가와 상담하세요."
}
```

- 비과세면 `taxable_gain` 이후 금액은 모두 0이고, `steps`는 비과세 판정 단계에서 끝납니다.
- 금액은 모두 int(원), 비율은 문자열(Decimal)입니다.

### 3.4 이력 API

**GET `/calculations`** 쿼리: `page`(기본 1), `size`(기본 20, 최대 100), `asset_type`(선택), `q`(제목 검색, 선택)

```json
{
  "items": [
    { "id": 12, "title": "주택 2026-04-01", "asset_type": "HOUSE",
      "acquisition_date": "2016-03-01", "transfer_date": "2026-04-01",
      "transfer_price": 1500000000, "is_tax_exempt": false,
      "total_tax": 4009500, "created_at": "2026-11-17T09:00:00Z" }
  ],
  "page": 1, "size": 20, "total": 1
}
```

**GET `/calculations/{id}`**: `{ id, title, memo, created_at, updated_at, input: CalculationRequest, result: CalculationResult }`
- 저장된 `result_json`을 **다시 계산하지 않고** 그대로 돌려줍니다.

**PATCH `/calculations/{id}`**: `{ title?, memo? }` → 수정된 상세 객체
**DELETE `/calculations/{id}`**: 204 No Content

### 3.5 세율 안내 API

**GET `/tax-rules/current?date=2026-11-17`**
```jsonc
{
  "rule_set": { "id": 1, "name": "...", "effective_from": "2023-01-01", "effective_to": null },
  "brackets": [ { "lower_bound": 0, "upper_bound": 14000000, "rate": "0.06", "progressive_deduction": 0 } ],
  "short_term_rates": [ { "asset_group": "HOUSING", "min_months": 0, "max_months": 12, "rate": "0.70" } ],
  "surcharges": [ { "code": "MULTI_HOUSE_2", "additional_rate": "0.20", "requires_regulated_area": true,
                    "suspended": true, "suspended_from": "2022-05-10", "suspended_to": "2026-05-09" } ],
  "ltcg_rates": { "GENERAL": [...], "ONE_HOUSE_HOLDING": [...], "ONE_HOUSE_RESIDENCE": [...] },
  "settings": { "HIGH_PRICE_THRESHOLD": 1200000000, "BASIC_DEDUCTION": 2500000, "...": "..." }
}
```
- `suspended`는 `date`가 한시 배제 기간 안에 있는지를 서버가 계산해서 넣습니다.

### 3.6 조정대상지역 API

- **GET `/regulated-areas/regions`** → `[{ "sido": "서울특별시", "sigungu": ["강남구", "강동구", ...] }, ...]`
  - 시드 파일에 전국 시·군·구 목록을 함께 넣습니다(조정대상지역이 아닌 곳도 선택할 수 있어야 함).
- **GET `/regulated-areas/check?sido=서울특별시&sigungu=강남구&date=2018-05-01`** → `{ "is_regulated": true, "designated_date": "2017-08-03", "released_date": null }`

### 3.7 오류 응답 형식

모든 오류는 아래 형식으로 통일합니다(FastAPI 기본 422 형식도 예외 핸들러에서 변환).

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "입력값을 확인해 주세요.",
    "details": [ { "field": "transfer_date", "message": "양도일은 취득일보다 뒤여야 합니다." } ]
  }
}
```

| HTTP | code | 상황 |
|---|---|---|
| 422 | `VALIDATION_ERROR` | 입력 검증 실패 |
| 404 | `NOT_FOUND` | 이력 없음 |
| 409 | `RULE_SET_NOT_FOUND` | 양도일에 맞는 세법 규칙 세트가 DB에 없음 |
| 500 | `INTERNAL_ERROR` | 그 밖의 서버 오류(상세 내용은 로그에만 남김) |

---

## 4. 세액 계산 엔진

### 4.1 공통 규칙

**금액 처리**
- 모든 중간 계산은 `Decimal`로 합니다. 각 단계 결과 금액은 **원 미만을 절사**(`ROUND_DOWN`)해서 int로 바꿉니다.
- 비율 곱셈 결과(장특공액, 고가주택 안분액, 지분 반영액)도 그 자리에서 원 미만 절사합니다.
- 양도차익이 0 이하이면 세액은 0입니다(양도차손). 이때 `warnings`에 "양도차손이 발생했습니다." 추가.

**기간 계산** (`period.py`, `dateutil.relativedelta` 사용)
- 보유기간: 취득일부터 양도일까지. `relativedelta(transfer_date, acquisition_date)`의 `years`(만 년수), `years*12 + months`(만 개월수)를 씁니다.
  - 예: 2016-03-01 취득, 2026-03-01 양도 → 10년(120개월). 2026-02-28 양도 → 9년.
- **세율 판정용 보유기간**(`rate_holding_months`): 상속이면 `decedent_acquisition_date`부터, 아니면 취득일부터 계산합니다.
- **장특공·비과세 판정용 보유기간**(`holding_years`): 취득일(상속이면 상속개시일)부터 계산합니다.
- 거주기간: `residence_years = residence_months // 12`

**예정신고 기한**: 양도일이 속한 달의 말일부터 2개월 → 양도월 + 2개월의 말일
- 예: 2026-04-01 양도 → 2026-06-30, 2026-12-15 양도 → 2027-02-28

### 4.2 계산 파이프라인

각 단계는 `steps` 배열에 한 항목씩 기록합니다(`code`는 아래 표 그대로).

| 순서 | code | 단계 | 계산 |
|---|---|---|---|
| 1 | `PERIODS` | 기간 계산 | §4.1 |
| 2 | `NECESSARY_EXPENSES` | 필요경비 합계 | `expenses` 각 항목 합 |
| 3 | `TRANSFER_GAIN` | 양도차익 | 양도가액 − 취득가액 − 필요경비 |
| 4 | `EXEMPTION` | 비과세 판정 | §4.3 |
| 5 | `HIGH_PRICE_ALLOCATION` | 고가주택 안분 | 고가주택일 때만. §4.3 |
| 6 | `OWNERSHIP` | 지분 반영 | 지분율이 100%가 아닐 때만. 과세대상 양도차익 × 지분율 / 100 |
| 7 | `LTCG_DEDUCTION` | 장기보유특별공제 | §4.4 |
| 8 | `TRANSFER_INCOME` | 양도소득금액 | 과세대상 양도차익 − 장특공액 |
| 9 | `BASIC_DEDUCTION` | 기본공제 | min(`remaining_basic_deduction`, 양도소득금액). 미등기면 0 |
| 10 | `TAX_BASE` | 과세표준 | 양도소득금액 − 기본공제 |
| 11 | `RATE_DECISION` | 세율 판정·산출세액 | §4.5 |
| 12 | `LOCAL_TAX` | 지방소득세 | 산출세액 × `LOCAL_TAX_RATE`, 원 미만 절사 |
| 13 | `TOTAL` | 총 납부세액 | 산출세액 + 지방소득세 |

> **지분 반영 순서**: 고가주택 기준(12억)은 **주택 전체 양도가액**으로 판정하므로, 고가주택 안분을 먼저 하고 그다음 지분을 반영합니다. 기본공제와 누진세율은 사람마다 따로 적용하므로 지분 반영 뒤에 계산합니다. 공동명의는 명의자마다 따로 계산해야 한다는 안내를 `warnings`에 넣습니다.

### 4.3 1세대1주택 비과세 판정 (`exemption.py`)

**대상 여부** — 아래를 모두 만족하면 비과세 대상입니다.
1. `asset_type == HOUSE` (조합원입주권 비과세 특례는 1차 범위 밖)
2. `is_unregistered == false`
3. 아래 둘 중 하나
   - `house_count == 1`
   - 일시적 2주택 요건 충족(아래)
4. 보유기간(`holding_years`) ≥ `ONE_HOUSE_MIN_HOLDING_YEARS`(2년)
5. 거주요건: `is_regulated_at_acquisition == true`이고 취득일 ≥ `RESIDENCE_REQUIREMENT_FROM`(2017-08-03)이면, `residence_years` ≥ `ONE_HOUSE_MIN_RESIDENCE_YEARS`(2년)

**일시적 2주택 요건**
- `house_count == 2` 그리고 `is_temporary_two_house == true`
- 신규 주택 취득일 ≥ 종전 주택(양도 주택) 취득일 + `TEMP_TWO_HOUSE_MIN_GAP_YEARS`(1년)
- 양도일 ≤ 신규 주택 취득일 + `TEMP_TWO_HOUSE_DISPOSAL_YEARS`(3년)
- 요건을 충족하지 못하면 비과세를 적용하지 않고, 어떤 요건이 빠졌는지 `warnings`에 적습니다.

**판정 결과**
- 대상이 아님 → `ExemptionType.NONE`, 일반 과세로 진행
- 대상이고 양도가액 ≤ `HIGH_PRICE_THRESHOLD`(12억) → `ONE_HOUSE_FULL`, **세액 0으로 종료**
- 대상이고 양도가액 > 12억 → `ONE_HOUSE_HIGH_PRICE`
  - 과세대상 양도차익 = 양도차익 × (양도가액 − 12억) / 양도가액 (원 미만 절사)
  - 비과세 대상이 아니어도 판정 결과(어떤 요건 때문에 탈락했는지)는 `steps[EXEMPTION].note`에 남깁니다.

### 4.4 장기보유특별공제 (`ltcg.py`)

**공제 배제**(공제율 0) — 하나라도 해당하면 배제
- `holding_years < LTCG_MIN_HOLDING_YEARS`(3년)
- `is_unregistered == true`
- `asset_type == PRESALE_RIGHT`
- 중과가 실제로 적용되고 그 중과 규칙의 `exclude_ltcg_deduction == 1`인 경우(다주택 중과)

**공제율 표 선택**
- `exemption_type == ONE_HOUSE_HIGH_PRICE`이고 `residence_years >= ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS`(2년) → **1세대1주택 표**
  - 공제율 = `ONE_HOUSE_HOLDING`[holding_years] + `ONE_HOUSE_RESIDENCE`[residence_years]
  - 거주 2년 이상 3년 미만 구간(8%)은 `holding_years >= 3`일 때만 적용
  - 합계 상한 80%
- 그 밖의 경우 → **일반 표**(`GENERAL`, 최대 30%)

**공제액** = 과세대상 양도차익 × 공제율 (원 미만 절사)

> `OCCUPANCY_RIGHT`(조합원입주권)는 원래 관리처분계획인가 전 기간에 대해서만 장특공을 적용합니다. 1차 버전은 전체 양도차익에 일반 표를 적용하고, 그 사실을 `warnings`에 알립니다.

### 4.5 세율 판정과 비교과세 (`rate.py`)

**1) 미등기**: `is_unregistered == true`이면 과세표준 × `UNREGISTERED_RATE`(70%)를 산출세액으로 하고 끝냅니다.

**2) 후보 세율 계산** — 해당하는 후보를 모두 계산하고, **세액이 가장 큰 것**을 적용합니다.

| 후보 | 조건 | 세액 |
|---|---|---|
| 기본세율 | 항상 | 누진세율표로 계산 |
| 기본세율 + 중과 | 중과 조건 충족(아래) | 과세표준 × (구간세율 + 가산세율) − 누진공제액 |
| 단기보유 세율 | `short_term_rate`에서 자산 그룹·`rate_holding_months`에 맞는 구간이 있을 때 | 과세표준 × 단기세율 |

- 중과 후보가 있으면 "기본세율" 후보는 비교에서 빠집니다(중과 세액이 항상 더 크므로 기본세율 대신 중과 세율과 단기세율을 비교).
- 모든 후보를 `rate_comparison`에 넣고, 적용한 후보에 `applied: true`를 표시합니다.

**3) 중과 조건**

| 규칙 | 조건 |
|---|---|
| `MULTI_HOUSE_2` | `HOUSE` 또는 `OCCUPANCY_RIGHT`, `house_count == 2`, `is_regulated_at_transfer`, 1세대1주택 비과세(일시적 2주택 포함) 대상이 아님, `surcharge_excluded == false`, 양도일이 한시 배제 기간 밖 |
| `MULTI_HOUSE_3` | 위와 같고 `house_count >= 3` |
| `NON_BUSINESS_LAND` | `LAND`이고 `is_non_business_land == true` |

- 양도일이 한시 배제 기간 안이면 중과를 적용하지 않고, `warnings`에 "다주택자 중과 한시 배제 기간이라 기본세율을 적용했습니다."를 추가합니다.

**4) 장특공과 세율의 순서**
중과 여부가 장특공 배제에 영향을 주므로, 실제 구현 순서는 다음과 같습니다.
1. 중과 적용 여부를 먼저 판정(`surcharge_applicable`)
2. 장특공 계산(§4.4, 중과 여부 반영)
3. 과세표준 계산
4. 후보 세율 비교

### 4.6 엔진 인터페이스

```python
@dataclass(frozen=True)
class TaxRules:
    rule_set_id: int
    rule_set_name: str
    brackets: list[Bracket]
    short_term_rates: list[ShortTermRate]
    surcharges: dict[str, SurchargeRule]
    ltcg_rates: dict[str, list[LtcgRate]]
    settings: Settings            # 타입 변환을 마친 기준값들

def calculate(inp: TaxInput, rules: TaxRules) -> TaxResult: ...
```

- `calculation_service.calculate(request, db)`
  1. `transfer_date`로 규칙 세트를 조회합니다. 없으면 `RuleSetNotFound` 예외 → 409
  2. DB 행을 `TaxRules`로 변환합니다(규칙 세트 id 기준 `lru_cache`로 캐싱. 시드를 다시 넣으면 캐시를 비움).
  3. `engine.calculate()` 호출
  4. `TaxResult` → `CalculationResult`(Pydantic)로 변환
  5. 저장 요청이면 `calculation` 테이블에 insert

---

## 5. 비기능 요구사항

| 항목 | 요구사항 |
|---|---|
| 성능 | 계산 API 응답 p95 100ms 이하(로컬) |
| CORS | `CORS_ORIGINS` 환경 변수의 출처만 허용 |
| 로깅 | 표준 `logging`, 요청마다 method/path/status/소요시간 기록. 입력 금액은 DEBUG 레벨에서만 기록 |
| 문서 | `/docs`(Swagger), `/redoc`. 모든 스키마 필드에 한글 `description` 작성 |
| OpenAPI | 프론트엔드 타입 생성을 위해 `/openapi.json` 제공 |
| 품질 | `ruff`, `mypy --strict`(services/tax), pytest 커버리지 90% 이상 |

---

## 6. 검증 테스트 케이스

`tests/services/tax/test_engine.py`에 아래 케이스를 그대로 넣고 모두 통과시켜야 합니다. 규칙 세트는 `db.md` §5 시드값(2023년 이후 양도분)을 씁니다. 별도 언급이 없으면 필요경비 항목은 `other`에 합산해서 넣고, 지분 100%, 기본공제 잔여 250만 원입니다.

### TC-01 1세대1주택 전액 비과세
- HOUSE / PURCHASE, 취득 2018-06-01 500,000,000, 양도 2026-03-15 1,000,000,000
- house_count=1, 비조정(취득·양도 모두 false), 거주 0개월
- **기대**: `exemption_type=ONE_HOUSE_FULL`, `total_tax=0`

### TC-02 1세대1주택 고가주택(장특공 80%)
- HOUSE / PURCHASE, 취득 2016-03-01 600,000,000, 양도 2026-04-01 1,500,000,000, 경비 20,000,000
- house_count=1, 거주 120개월
- **기대**
  | 항목 | 값 |
  |---|---|
  | 양도차익 | 880,000,000 |
  | 과세대상 양도차익 | 880,000,000 × 3억/15억 = 176,000,000 |
  | 장특공 | 80%(보유 10년 40% + 거주 10년 40%) = 140,800,000 |
  | 양도소득금액 | 35,200,000 |
  | 과세표준 | 32,700,000 |
  | 산출세액 | 32,700,000 × 15% − 1,260,000 = 3,645,000 |
  | 지방소득세 | 364,500 |
  | 총 납부세액 | 4,009,500 |
  | 신고기한 | 2026-06-30 |

### TC-03 2주택 일반과세(비조정, 장특공 일반)
- HOUSE, 취득 2020-01-10 300,000,000, 양도 2026-02-10 400,000,000, 경비 10,000,000
- house_count=2, 비조정, 일시적 2주택 아님
- **기대**: 양도차익 90,000,000 → 장특공 12%(6년) 10,800,000 → 소득금액 79,200,000 → 과세표준 76,700,000 → 산출세액 76,700,000 × 24% − 5,760,000 = **12,648,000** → 지방세 1,264,800 → 총 **13,912,800**

### TC-04 주택 단기보유(1년 미만) 비교과세
- HOUSE, 취득 2025-09-01 500,000,000, 양도 2026-06-01 550,000,000, 경비 0
- house_count=1 (보유 2년 미만이라 비과세 아님)
- **기대**: 양도차익 50,000,000, 장특공 0, 과세표준 47,500,000
  - 기본세율 후보: 47,500,000 × 15% − 1,260,000 = 5,865,000
  - 단기세율 후보(70%): 33,250,000 ← **적용**
  - 지방세 3,325,000, 총 **36,575,000**

### TC-05 비사업용 토지(+10%p)
- LAND, is_non_business_land=true, 취득 2015-05-01 100,000,000, 양도 2026-05-02 300,000,000, 경비 5,000,000
- **기대**: 양도차익 195,000,000 → 장특공 22%(11년) 42,900,000 → 소득금액 152,100,000 → 과세표준 149,600,000
  - 산출세액: 149,600,000 × (35% + 10%) − 15,440,000 = **51,880,000**
  - 지방세 5,188,000, 총 **57,068,000**

### TC-06 일시적 2주택 비과세
- HOUSE, 취득 2019-01-01 400,000,000, 양도 2026-01-15 900,000,000
- house_count=2, is_temporary_two_house=true, 신규 주택 취득 2024-03-01, 비조정
- **기대**: `ONE_HOUSE_FULL`, `total_tax=0`

### TC-07 일시적 2주택 처분기한 초과
- TC-06에서 신규 주택 취득일만 2022-12-01로 변경(양도일이 3년 경과)
- **기대**: `exemption_type=NONE`, `warnings`에 처분기한 초과 안내, 일반 과세로 계산

### TC-08 조정대상지역 취득 + 거주요건 미충족
- HOUSE, 취득 2018-01-10(조정 true) 700,000,000, 양도 2026-03-10 1,000,000,000, house_count=1, 거주 12개월
- **기대**: 비과세 아님(거주 2년 미만), 장특공은 일반 표(16%, 8년) 적용

### TC-09 조정지역 2주택, 한시 배제 기간 내 양도
- HOUSE, house_count=2, is_regulated_at_transfer=true, 양도일이 `suspended_from ~ suspended_to` 안
- **기대**: 중과 미적용, 장특공 일반 표 적용, 한시 배제 경고 포함

### TC-10 조정지역 3주택, 한시 배제 종료 후 양도
- 테스트용 규칙(`suspended_to`를 과거 날짜로 바꾼 fixture)으로 계산
- **기대**: 기본세율 + 30%p, 장특공 0

### TC-11 미등기
- is_unregistered=true
- **기대**: 장특공 0, 기본공제 0, 산출세액 = 과세표준 × 70%

### TC-12 양도차손
- 양도가액 < 취득가액
- **기대**: 모든 세액 0, 양도차손 경고

### TC-13 지분 50% 공동명의 고가주택
- TC-02와 같은 조건, ownership_ratio=50
- **기대**: 과세대상 양도차익 88,000,000 → 장특공 70,400,000 → 소득금액 17,600,000 → 과세표준 15,100,000 → 산출세액 15,100,000 × 15% − 1,260,000 = **1,005,000**, 지방세 100,500, 총 **1,105,500**

### TC-14 경계값
- 양도가액이 정확히 1,200,000,000 → 전액 비과세(초과일 때만 고가주택)
- 보유기간 정확히 2년(2024-03-01 → 2026-03-01) → 비과세 보유요건 충족
- 과세표준이 정확히 14,000,000 → 6% 구간 적용

### TC-15 세율 판정용 보유기간(상속)
- LAND, INHERITANCE, 상속개시일 2025-10-01, 피상속인 취득 2010-01-01, 양도 2026-03-01
- **기대**: 단기세율 미적용(세율 판정용 보유기간은 피상속인 취득일부터), 장특공 0(장특공 보유기간은 상속개시일부터라 3년 미만)

---

## 7. API 통합 테스트(필수 시나리오)

1. `POST /calculations/preview`에 TC-02 입력 → 200, `summary.total_tax == 4009500`
2. `POST /calculations` → 201, `calculation_id` 발급 → `GET /calculations/{id}`로 같은 결과 확인
3. `GET /calculations?page=1&size=10` → 방금 저장한 항목 포함
4. `PATCH` 제목 수정 → 반영 확인 / `DELETE` → 204, 다시 조회하면 404
5. 양도일 < 취득일 → 422, `error.details[0].field == "transfer_date"`
6. 규칙 세트보다 이른 양도일(예: 2010-01-01) → 409 `RULE_SET_NOT_FOUND`
7. `GET /tax-rules/current` → 누진세율 8구간 반환
