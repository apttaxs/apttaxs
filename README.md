# RealTax — 부동산 양도소득세 계산기

React + FastAPI + SQLite. 전체 설계는 [guide.md](./guide.md), 세부 명세는 [front.md](./front.md) · [backend.md](./backend.md) · [db.md](./db.md)를 보세요.

## 원클릭 실행 ⚡

| 환경 | 방법 |
|---|---|
| Windows | 프로젝트 폴더의 **`start.bat` 더블클릭** |
| macOS / Linux / WSL | `./start.sh` |
| 어디서든 | 루트에서 `npm run dev` 또는 `npm start` |
| 설치만 | 루트에서 `npm run setup` |

한 번에 다음을 처리합니다 (`scripts/dev.mjs`):

1. 프론트 패키지 설치 (`package-lock.json`이 바뀌었거나 처음일 때만)
2. 백엔드 가상환경 생성 + 패키지 설치 (`requirements.txt`가 바뀌었거나 처음일 때만)
3. DB 마이그레이션 + 시드
4. 백엔드(:8000)와 프론트(:5173) 동시 실행 — 로그는 `[backend]`/`[frontend]` 접두사로 한 창에 표시
5. 준비되면 브라우저 자동 열기

종료는 **Ctrl+C** (두 서버 모두 정리). 필요한 것: Node.js 18+, Python 3.10+ (파이썬이 없으면 백엔드를 건너뛰고 프론트만 목업으로 실행).

| 환경변수 | 효과 |
|---|---|
| `NO_OPEN=1` | 브라우저 자동 열기 끔 |
| `SKIP_BACKEND=1` | 프론트만 실행 |
| `PYTHON=경로` | 사용할 파이썬 지정 |
| `BACKEND_PORT`, `FRONTEND_PORT` | 포트 변경 (기본 8000 / 5173) |

> Windows와 WSL을 번갈아 써도 됩니다. venv는 OS별로 따로 만들고(`.venv` / `.venv-win`), `node_modules`는 OS가 바뀌면 자동으로 다시 설치합니다.
> 프로젝트가 OneDrive 폴더에 있으면 동기화가 `node_modules`를 잠가 설치가 실패할 수 있습니다. 그럴 땐 다시 실행하거나, OneDrive 밖으로 옮기는 것을 권장합니다.

## 수동 실행: 프론트만 (백엔드 불필요)

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

`frontend/.env.development`의 `VITE_API_MOCK=true` 때문에 브라우저 안의 **목업 API**(`src/api/mock/`)로 동작합니다.
목업 엔진은 백엔드 계산 엔진(`backend/app/services/tax`)을 옮긴 것이라 같은 세액을 냅니다.
계산 이력은 브라우저 localStorage에 저장됩니다. 헤더의 "목업" 배지로 모드를 구분할 수 있습니다.

## 백엔드 실행

```bash
cd backend
python3 -m venv .venv            # WSL에서 ensurepip 오류가 나면 아래 두 줄로 대신
# python3 -m venv --without-pip .venv
# python3 -m pip --python .venv/bin/python install -r requirements.txt
.venv/bin/pip install -r requirements.txt
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed.run
.venv/bin/uvicorn app.main:app --reload --port 8000   # http://localhost:8000/docs
```

프론트를 실제 백엔드에 붙이려면 `frontend/.env.development`에서 `VITE_API_MOCK=false`로 바꾸세요(Vite가 `/api`를 8000번으로 프록시).

## 구현 현황

| 영역 | 상태 |
|---|---|
| DB 스키마·시드 (M1) | ✅ 로컬 SQLite / 운영 PostgreSQL 자동 선택 (`APP_ENV`) |
| 계산 엔진 (M2) | ✅ TC-01~15 통과 |
| API (M3) | 🚧 라우터·스키마·오류 형식만. `/health` 외에는 501 반환 |
| 프론트 UI (M4~M6) | ✅ 원페이지 계산기, 결과, 이력, 세율 안내 (목업 API) |
| E2E (M7) | ⏳ |
| 자동 배포 | ✅ GitHub Actions: `main` 푸시 → 테스트 → apttaxs.com 배포 ([guide.md §9.4](./guide.md)) |

## 테스트

```bash
cd backend && .venv/bin/python -m pytest      # 엔진 + API 뼈대
cd frontend && npm test                       # 유틸·스키마·컴포넌트·목업 엔진·앱 통합
```

> ⚠️ 시드의 다주택 중과 한시 배제 종료일(2026-05-09)과 조정대상지역 목록은 예시 값입니다. 실제 고시로 확인하세요.
