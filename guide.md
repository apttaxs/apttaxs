# RealTax — 부동산 세금 계산기(취득세·보유세·양도세) 전체 프로젝트 가이드

> 최종 업데이트: 2026-12-13 · 운영: https://apttaxs.com · 저장소: https://github.com/apttaxs/apttaxs

> 이 문서는 프로젝트 전체의 출발점입니다. 세부 명세는 아래 문서를 참고하세요.
>
> | 문서 | 내용 |
> |---|---|
> | [front.md](./front.md) | 프론트엔드(React) 화면·컴포넌트·상태 관리 명세 |
> | [backend.md](./backend.md) | 백엔드(FastAPI) API·세액 계산 엔진 명세 |
> | [db.md](./db.md) | 데이터베이스(로컬 SQLite / 운영 PostgreSQL) 테이블·초기 데이터 명세 |

---

## 0. 현재 상태 한눈에 보기 (2026-12-13)

| 영역 | 상태 | 자세히 |
|---|---|---|
| DB 스키마·시드 (M1) | ✅ Alembic `0001`, 시드 멱등 실행. 로컬 SQLite / 운영 PostgreSQL 자동 선택 | [db.md §0](./db.md) |
| 양도세 계산 엔진 (M2) | ✅ Python 엔진 TC-01~15 통과, 같은 엔진을 TS로 옮긴 목업 엔진 있음 | [backend.md §0](./backend.md) |
| API (M3) | 🚧 `/health`만 동작, 나머지는 501 | [backend.md §0.2](./backend.md) |
| 프론트 UI (M4~M6) | ✅ 취득세·보유세·양도세 허브, 결과, 이력, 세율 안내(목업 API) | [front.md §0](./front.md) |
| 취득세·보유세 | ✅ 프론트 전용 TS 엔진(설계 이후 추가) | [front.md §0.4](./front.md) |
| E2E (M7) | ⏳ 미착수 | |
| 운영 배포 | ✅ EC2 + nginx + Let's Encrypt + gunicorn(systemd) + PostgreSQL 17 | §9 |
| 테스트 | ✅ pytest 56개(PostgreSQL 마이그레이션 포함) · Vitest 82개 통과 | §8 |
| 자동 배포 | ✅ GitHub Actions: `main` 푸시 → 테스트 → EC2 `deploy.sh` (Secrets 등록 필요) | §9.4 |

> 운영 프론트는 `VITE_API_MOCK=true`로 빌드돼 **백엔드 계산 API 없이 브라우저 안에서 계산**합니다. 이력은 사용자 브라우저(localStorage)에 저장됩니다.

---

## 1. 프로젝트 개요

### 1.1 목표
대한민국 소득세법 기준으로 **부동산 양도소득세와 지방소득세를 계산**하는 웹 애플리케이션을 만듭니다. 계산 결과는 최종 금액만 보여주지 않고, **계산 과정을 단계별로** 보여줍니다.

### 1.2 핵심 기능
| # | 기능 | 설명 |
|---|---|---|
| F1 | 양도세 계산 | 자산 종류, 취득·양도 정보, 보유 주택 수 등을 입력하면 세액을 계산 |
| F2 | 1세대 1주택 비과세 판정 | 보유·거주 요건과 12억 원 고가주택 기준을 판정 |
| F3 | 장기보유특별공제 | 일반 공제표(최대 30%)와 1세대 1주택 공제표(최대 80%) 적용 |
| F4 | 세율 판정 | 기본 누진세율, 단기보유 세율, 중과세율, 미등기 세율을 비교해 적용 |
| F5 | 계산 과정 표시 | 양도차익 → 과세표준 → 산출세액까지 단계별로 표시 |
| F6 | 계산 이력 | 계산 결과를 저장·조회·삭제·복제 |
| F7 | 세율 안내 | 현재 적용 중인 세율표와 공제율표 조회 |
| F8 | 세법 버전 관리 | 세율·공제율을 DB에 **시행일 기준으로** 저장해서, 양도일에 맞는 세법을 자동 적용 |
| F9 | 취득세 계산 *(추가)* | 매매 취득세 + 지방교육세 + 농어촌특별세. 다주택·조정지역 중과, 생애최초 감면 |
| F10 | 보유세 계산 *(추가)* | 재산세 + 종합부동산세. 2026~2029년 연도별 비교(2027년 이후는 2026 세제개편안 가정) |
| F11 | 양도 시점 비교 *(추가)* | 올해, 1·2·3년 뒤 양도 시 세액을 계산식 표로 비교 |

### 1.3 범위에서 제외(1차 버전)
- 실제 홈택스 신고 연동
- 감면(조세특례제한법상 8년 자경농지, 신축주택 감면 등). 단, 확장할 수 있는 구조로 설계
- 이월과세(배우자·직계존비속 증여 후 10년 내 양도), 부당행위계산 부인
- 환산취득가액 자동 산정(공시가격 API 연동). 수동 입력은 지원
- 회원가입/로그인. 1차는 단일 사용자 로컬 실행 기준

### 1.4 면책 고지(필수)
계산 결과는 **참고용**이며 세무 신고의 근거가 될 수 없다는 문구를 결과 화면과 API 응답에 반드시 넣습니다. 세법은 자주 바뀌므로, 세율 데이터는 코드에 하드코딩하지 않고 DB(`tax_rule_*` 테이블)로 관리합니다.

---

## 2. 기술 스택

| 영역 | 기술 | 버전(권장) | 비고 |
|---|---|---|---|
| 프론트엔드 | React + TypeScript | React 18 이상 | Vite로 빌드 |
| 라우팅 | React Router | v6 이상 | |
| 서버 상태 | TanStack Query | v5 | API 캐싱 |
| 폼 | React Hook Form + Zod | | 입력 검증 |
| 스타일 | Tailwind CSS | v3 이상 | |
| 백엔드 | FastAPI | 0.110 이상 | Python 3.11 이상 |
| 검증 | Pydantic | v2 | |
| ORM | SQLAlchemy | 2.x | |
| 마이그레이션 | Alembic | | |
| DB | SQLite / PostgreSQL | 3.x / 17 | 로컬: `backend/data/realtax.db`, 운영: PostgreSQL `apttaxs`. `APP_ENV`로 자동 선택 |
| DB 드라이버 | psycopg | 3.x | PostgreSQL 전용(`psycopg[binary]`) |
| 테스트 | pytest / Vitest / Playwright | | Playwright는 미도입 |
| 운영 | nginx + gunicorn(UvicornWorker) + systemd | | Amazon Linux 2023, Let's Encrypt |

---

## 3. 시스템 구성

```
┌──────────────────────┐   HTTP (JSON)   ┌──────────────────────────┐
│  React (Vite)        │ ──────────────▶ │  FastAPI                 │
│  localhost:5173      │ ◀────────────── │  localhost:8000          │
│  - 입력 폼(위저드)    │                 │  ├ api (라우터)          │
│  - 결과/계산과정      │                 │  ├ services (계산 엔진)  │
│  - 이력/세율 안내     │                 │  ├ repositories          │
└──────────────────────┘                 │  └ models (SQLAlchemy)   │
                                         └────────────┬─────────────┘
                                                      │
                                              ┌───────▼────────┐
                                              │ SQLite         │
                                              │ realtax.db     │
                                              └────────────────┘
```

**운영 구성(현재)**

```
브라우저 ──HTTPS──▶ nginx (apttaxs.com, :443)
                     ├─ /       → frontend/dist (정적, SPA)
                     └─ /api/   → 127.0.0.1:8000 gunicorn+uvicorn ×2 → PostgreSQL 17 (127.0.0.1:5432)
```

- ⚠️ 현재는 예외적으로 프론트 목업 엔진이 계산합니다. 백엔드 API(M3)가 완성되면 원칙대로 백엔드 계산으로 돌아갑니다.
- 세액 계산은 **백엔드에서만** 합니다. 프론트엔드는 입력 검증과 결과 표시만 맡습니다. 계산 로직을 한 곳에서 관리해서 결과가 어긋나지 않게 하기 위해서입니다.
- 개발 중에는 Vite 프록시(`/api` → `http://localhost:8000`)로 CORS 문제를 피합니다.

---

## 4. 디렉터리 구조

```
apttaxs/                     # 운영 서버 경로: /var/www/apttaxs
├── .github/workflows/deploy.yml  # CI 테스트 + 자동 배포
├── guide.md                 # 이 문서
├── front.md
├── backend.md
├── db.md
├── README.md
├── package.json             # 루트 원클릭 스크립트(npm start / npm test)
├── start.sh / start.bat     # 원클릭 실행(macOS·Linux / Windows)
├── scripts/
│   ├── dev.mjs              # 설치 → DB 준비 → 백엔드·프론트 동시 실행
│   └── deploy.sh            # 운영 배포
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── api/             # API 클라이언트, 타입, mock/(브라우저 목업 API·엔진)
│       ├── components/      # 공통 UI 컴포넌트
│       ├── features/
│       │   ├── taxes/       # 첫 화면: 취득·보유·양도 계산기 허브
│       │   ├── result/      # 결과/계산 과정
│       │   ├── history/     # 계산 이력
│       │   └── rules/       # 세율 안내
│       ├── hooks/
│       ├── lib/             # 금액 포맷, 날짜 유틸
│       └── types/
└── backend/
    ├── pyproject.toml       # 또는 requirements.txt
    ├── alembic.ini
    ├── alembic/
    ├── data/                # realtax.db (git 제외)
    ├── app/
    │   ├── main.py
    │   ├── config.py
    │   ├── database.py
    │   ├── api/v1/          # 라우터
    │   ├── schemas/         # Pydantic 모델
    │   ├── models/          # SQLAlchemy 모델
    │   ├── repositories/
    │   ├── services/
    │   │   └── tax/         # 계산 엔진(단계별 모듈)
    │   └── seed/            # 초기 세율 데이터
    └── tests/
```

---

## 5. 개발 환경 설정

### 5.0 원클릭 실행 (권장)
```bash
npm start            # 또는 ./start.sh (macOS·Linux·WSL), start.bat (Windows)
```
- `scripts/dev.mjs`가 처리하는 일: 파이썬 venv와 npm 패키지 설치(바뀐 경우만) → `alembic upgrade head` → 시드 → 백엔드(8000)와 프론트(5173) 동시 실행 → 브라우저 열기
- 옵션(환경 변수): `NO_OPEN=1`, `SKIP_BACKEND=1`(프론트만), `PYTHON=<경로>`, `BACKEND_PORT`, `FRONTEND_PORT`
- `npm run setup`: 설치만 합니다
- `npm test`: 프론트와 백엔드 테스트를 모두 실행합니다

### 5.1 사전 준비
- Node.js 18 이상(운영 서버는 18.20). 20 LTS 권장
- Python 3.11 이상
- (Windows) WSL2 사용을 권장합니다. 프로젝트 경로에 한글과 공백(`바탕 화면`)이 들어 있으니 셸 명령에서 경로를 따옴표로 감싸세요.

### 5.2 백엔드
```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head               # 테이블 생성
python -m app.seed.run             # 세율/공제율/조정대상지역 초기 데이터 입력
uvicorn app.main:app --reload --port 8000
```
- API 문서: http://localhost:8000/docs (Swagger UI)

### 5.3 프론트엔드
```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

### 5.4 환경 변수
| 파일 | 변수 | 기본값 | 설명 |
|---|---|---|---|
| `backend/.env` | `APP_ENV` | `development` | DB 자동 선택 기준(아래 표). `production`이면 docs 비활성화 |
| | `DATABASE_URL` | (비움) | 넣으면 `APP_ENV`와 상관없이 이 DB 사용. `postgresql://…`은 psycopg 드라이버로 자동 변환 |
| | `POSTGRES_HOST` / `PORT` / `DB` / `USER` / `PASSWORD` | `127.0.0.1` / `5432` / `apttaxs` / `apttaxs` / (필수) | `APP_ENV=production`일 때 PostgreSQL 접속 정보 |
| | `CORS_ORIGINS` | `http://localhost:5173` | 쉼표로 구분 |
| `frontend/.env.*` | `VITE_API_BASE_URL` | `/api/v1` | API 기본 경로 |
| | `VITE_API_MOCK` | `true` | `true`면 브라우저 목업 API 사용. `.env.development`(개발)와 `.env.production`(운영 빌드) 모두 현재 `true` |

**DB 자동 선택** (`backend/app/config.py`, Alembic·앱·시드가 모두 같은 규칙 사용)

| 조건 | 사용하는 DB |
|---|---|
| `DATABASE_URL`이 있음 | 그 URL(최우선) |
| `APP_ENV=production` | PostgreSQL: `POSTGRES_*`로 URL 조립. `POSTGRES_PASSWORD`가 없으면 시작할 때 오류 |
| 그 외(`development`, `test`) | SQLite `backend/data/realtax.db` |

```bash
alembic upgrade head                      # 현재 환경의 DB에 마이그레이션
alembic -x url=postgresql://u:p@host/db upgrade head   # 특정 DB를 직접 지정
alembic revision --autogenerate -m "..."  # 모델 변경 후 새 마이그레이션 생성(SQLite·PostgreSQL 모두에서 검증)
```

> 프론트를 실제 백엔드에 붙이려면 `VITE_API_MOCK=false`로 바꿉니다. 개발 중에는 Vite가 `/api`를 8000번으로 프록시합니다.

---

## 6. 개발 순서(권장 마일스톤)

| 단계 | 작업 | 완료 기준 |
|---|---|---|
| M1 | DB 스키마 + 시드 데이터 | `alembic upgrade head`와 시드 스크립트가 오류 없이 실행 |
| M2 | 계산 엔진(순수 함수) | `backend.md` §6의 검증 케이스가 pytest로 모두 통과 |
| M3 | 계산 API + 이력 API | Swagger에서 계산·저장·조회 가능 |
| M4 | 프론트 입력 위저드 | 모든 입력 항목 검증과 조건부 노출 동작 |
| M5 | 결과·계산 과정 화면 | API 응답의 `steps`를 단계별로 렌더링 |
| M6 | 이력·세율 안내 화면 | 목록·상세·삭제·복제 동작 |
| M7 | E2E 테스트 + 다듬기 | Playwright 주요 시나리오 통과, 모바일 대응 |

> **계산 엔진(M2)은 API·DB보다 먼저, 테스트부터 작성하는 방식(TDD)으로** 개발하길 권장합니다. 세금 계산은 정확성이 가장 중요합니다.

---

## 7. 코딩 규칙

### 7.1 공통
- 금액은 **원 단위 정수**로 다룹니다. 부동소수점(`float`)은 쓰지 않습니다.
  - 백엔드: `int` 또는 `Decimal`. 비율 계산은 `Decimal`로 하고, 결과는 원 미만 절사
  - 프론트엔드: `number`(정수)로 주고받고, 표시할 때만 포맷
- 날짜는 `YYYY-MM-DD`(ISO 8601) 문자열로 주고받습니다.
- 열거형 값은 영문 대문자 스네이크 케이스(`HOUSE`, `PRESALE_RIGHT`)를 쓰고, 화면 표시용 한글 라벨은 프론트엔드에서 매핑합니다.
- API JSON 필드명은 `snake_case`로 통일합니다(프론트도 그대로 사용).

### 7.2 백엔드
- 포맷터/린터: `ruff`, `ruff format`. 타입 체크: `mypy --strict`(services/tax 모듈은 필수)
- 계산 엔진은 DB에 의존하지 않는 **순수 함수**로 작성하고, 세율 데이터는 인자로 주입합니다.

### 7.3 프론트엔드
- `eslint` + `prettier`, TypeScript `strict: true`
- API 타입은 백엔드 OpenAPI 스키마에서 생성합니다(`openapi-typescript`).

### 7.4 Git
- 브랜치: `main`(배포), `develop`, `feature/<기능명>`
- 커밋 메시지: `feat:`, `fix:`, `docs:`, `test:`, `refactor:` 접두어 사용
- `.gitignore`: `node_modules/`, `.venv/`, `backend/data/*.db`, `.env`

---

## 8. 테스트 전략

| 레벨 | 도구 | 대상 | 목표 |
|---|---|---|---|
| 단위 | pytest | 계산 엔진 각 단계 | 분기 커버리지 95% 이상 |
| 통합 | pytest + httpx `TestClient` | API 엔드포인트 + 임시 SQLite | 주요 엔드포인트 모두 |
| 단위 | Vitest + Testing Library | 금액 포맷, 폼 검증, 컴포넌트 | 핵심 유틸 100% |
| E2E | Playwright | 입력 → 결과 → 저장 → 이력 | 대표 시나리오 5개 이상 |

- 세액 검증 케이스는 `backend.md` §6에 정리돼 있습니다. 실제 세무 사례(국세청 예시 등)로 케이스를 계속 늘려 가세요.

---

## 9. 운영 배포 (apttaxs.com)

### 9.1 서버 구성
| 항목 | 값 |
|---|---|
| 서버 | AWS EC2, Amazon Linux 2023 |
| 코드 경로 | `/var/www/apttaxs` (소유자 `ec2-user`, GitHub `main` 체크아웃) |
| 웹 서버 | nginx `/etc/nginx/conf.d/apttaxs.conf`: 정적 `frontend/dist`, `/api/` → `127.0.0.1:8000` |
| SSL | certbot(Let's Encrypt), `apttaxs.com` + `www.apttaxs.com`. http와 www는 `https://apttaxs.com`으로 301 |
| 백엔드 서비스 | systemd `apttaxs-backend.service`: gunicorn + UvicornWorker, 워커 2개, `127.0.0.1:8000` |
| DB | PostgreSQL 17 (`postgresql.service`, localhost 전용, scram-sha-256). DB `apttaxs`, 테스트용 `apttaxs_test` |
| 런타임 | Python 3.11, Node.js 18 |

### 9.2 최초 서버 셋업 (요약)
```bash
sudo dnf install -y nginx certbot python3-certbot-nginx nodejs npm python3.11 postgresql17-server postgresql17
sudo systemctl enable --now nginx
# PostgreSQL: 초기화 → pg_hba.conf의 127.0.0.1/::1 host 줄을 ident → scram-sha-256 으로 변경 → 시작
sudo postgresql-setup --initdb
sudo sed -i -E 's/^(host\s+all\s+all\s+(127\.0\.0\.1\/32|::1\/128)\s+)ident$/\1scram-sha-256/' /var/lib/pgsql/data/pg_hba.conf
sudo systemctl enable --now postgresql
sudo -u postgres psql -c "CREATE ROLE apttaxs LOGIN PASSWORD '<비밀번호>'" \
  -c "CREATE DATABASE apttaxs OWNER apttaxs ENCODING 'UTF8' TEMPLATE template0"
sudo mkdir -p /var/www/apttaxs && sudo chown ec2-user:ec2-user /var/www/apttaxs
git clone https://github.com/apttaxs/apttaxs.git /var/www/apttaxs
# backend/.env 작성(chmod 600): APP_ENV=production, CORS_ORIGINS=https://apttaxs.com, POSTGRES_PASSWORD=<비밀번호>
# /etc/nginx/conf.d/apttaxs.conf, /etc/systemd/system/apttaxs-backend.service(+ .d/postgresql.conf) 배치 (backend.md §0.5)
sudo certbot --nginx -d apttaxs.com -d www.apttaxs.com
sudo systemctl daemon-reload && sudo systemctl enable --now apttaxs-backend
/var/www/apttaxs/scripts/deploy.sh
```

### 9.3 배포 (`scripts/deploy.sh`)
```bash
/var/www/apttaxs/scripts/deploy.sh             # git pull --ff-only 후 배포
SKIP_PULL=1 /var/www/apttaxs/scripts/deploy.sh # 현재 작업 트리 그대로 배포
```
스크립트가 순서대로 하는 일:
1. `git pull`
2. 백엔드: venv와 `requirements.txt`, gunicorn 설치 → `alembic upgrade head` → 시드
3. 프론트: `npm ci` → `npm run build`
4. `systemctl restart apttaxs-backend`, `nginx -t && reload`
5. `/api/v1/health`와 `https://apttaxs.com/` 응답 확인

### 9.4 자동 배포 (GitHub Actions)

`.github/workflows/deploy.yml`은 `main`에 푸시하거나 Actions 탭에서 수동으로 실행하면 돌아갑니다.

| 잡 | 내용 |
|---|---|
| `backend-test` | Python 3.11, `ruff check`, `pytest`(PostgreSQL 17 서비스 컨테이너로 마이그레이션까지 검증) |
| `frontend-test` | Node 18, `npm ci` → `npm test` → `npm run build` |
| `deploy` | 두 테스트가 통과한 뒤 배포 전용 SSH 키로 EC2에 접속해 `scripts/deploy.sh` 실행. `concurrency`로 한 번에 하나만 실행 |

**서버 쪽 준비** (완료됨)
- 배포 전용 키: `~/.ssh/apttaxs_deploy`(ed25519)
- `~/.ssh/authorized_keys`에 `restrict,command="/var/www/apttaxs/scripts/deploy.sh"`로 등록했습니다. 이 키로는 배포 스크립트만 실행할 수 있고, 셸·포트 포워딩은 막혀 있습니다.
- `deploy.sh`는 `flock`으로 같은 시간에 두 번 배포되지 않게 막습니다. health 확인에 실패하면 로그를 출력하고 실패(exit 1)로 끝납니다.

**GitHub 쪽 준비** (저장소 → Settings → Secrets and variables → Actions → New repository secret)

| Secret | 값 |
|---|---|
| `EC2_HOST` | `apttaxs.com`(또는 EC2 공인 IP) |
| `EC2_USER` | `ec2-user` |
| `EC2_SSH_KEY` | 서버에서 `cat ~/.ssh/apttaxs_deploy`로 본 개인키 전체(`-----BEGIN`부터 `END-----`까지) |
| `EC2_PORT` | (선택) SSH 포트. 기본값 22 |

- EC2 **보안 그룹**에서 22번 포트를 GitHub Actions 러너가 접속할 수 있게 열어야 합니다. 러너 IP는 고정되지 않습니다.
- 키가 유출되면 `authorized_keys`에서 해당 줄을 지우고 키를 새로 만듭니다.

### 9.5 운영 점검 명령
```bash
systemctl status apttaxs-backend nginx
journalctl -u apttaxs-backend -f          # 백엔드 로그(요청 로그 포함)
curl -s http://127.0.0.1:8000/api/v1/health
systemctl status postgresql
sudo -u postgres psql apttaxs -c '\dt'     # 운영 DB 테이블
sudo -u postgres pg_dump -Fc apttaxs > ~/apttaxs-$(date +%F).dump   # 백업
sudo certbot renew --dry-run              # 인증서 갱신 점검
```

### 9.6 확장 시 참고
- 2026-12-13에 운영 DB를 SQLite에서 PostgreSQL로 옮겼습니다. 이전 SQLite 파일(`backend/data/realtax.db`)은 서버에 백업으로 남아 있습니다.

---

## 10. 세법 유지보수 절차

세법이 바뀌면 코드 대신 **DB 데이터만** 추가합니다.

1. 개정 내용 확인: 국세청, 기획재정부 세법개정안, 국가법령정보센터
2. `tax_rule_set`에 새 행 추가(`effective_from` = 시행일)
3. 바뀐 세율표·공제율표·설정값을 새 `rule_set_id`로 입력
4. 새 기준으로 검증 케이스 추가 → pytest 통과 확인
5. 조정대상지역이 바뀌면 `regulated_area` 테이블에 지정·해제일 반영

> ⚠️ **개발 시작 전 반드시 확인할 항목**(시점에 따라 바뀜)
> - 다주택자 중과세 한시 배제의 연장 여부와 종료일
> - 현재 조정대상지역 지정 현황
> - 1세대 1주택 고가주택 기준금액(현행 12억 원)
> - 일시적 2주택 종전주택 처분기한(현행 3년)

---

## 11. 용어 정리

| 용어 | 설명 |
|---|---|
| 양도가액 | 부동산을 판 금액(실거래가) |
| 취득가액 | 부동산을 산 금액(실거래가) |
| 필요경비 | 취득세, 중개수수료, 법무사 비용, 자본적 지출(샷시·확장 등) |
| 양도차익 | 양도가액 − 취득가액 − 필요경비 |
| 장기보유특별공제(장특공) | 3년 이상 보유하면 양도차익에서 일정 비율을 빼 주는 공제 |
| 양도소득금액 | 양도차익 − 장기보유특별공제 |
| 양도소득 기본공제 | 1인당 연 250만 원(자산 그룹별) |
| 과세표준 | 양도소득금액 − 기본공제 |
| 산출세액 | 과세표준 × 세율 − 누진공제액 |
| 지방소득세 | 양도소득세 산출세액의 10% |
| 조정대상지역 | 주택시장 과열로 국토교통부가 지정한 지역. 거주요건·중과 판정에 사용 |
| 고가주택 | 양도가액 12억 원 초과 주택. 1주택이어도 초과분은 과세 |
| 중과세 | 다주택자·비사업용 토지에 기본세율보다 높은 세율을 적용하는 것 |
