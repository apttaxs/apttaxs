# RealTax — 프론트엔드 명세서 (front.md)

> 관련 문서: [guide.md](./guide.md) · [backend.md](./backend.md) · [db.md](./db.md)

---

## 0. 현재 구현 현황 (2026-12-13 기준)

> 이 절은 **실제 코드 기준**의 현황입니다. §1 이하는 최초 설계 명세이며, 달라진 부분은 이 절이 우선합니다.

### 0.1 요약
| 항목 | 상태 |
|---|---|
| 운영 URL | https://apttaxs.com (nginx가 `frontend/dist` 정적 서빙) |
| API 연결 방식 | **목업 API**(`VITE_API_MOCK=true`): 백엔드 계산 API가 아직 501이라, 같은 엔진을 TS로 옮긴 `src/api/mock`이 브라우저 안에서 응답 |
| 이력 저장소 | 브라우저 `localStorage`(`realtax:mock:calculations`). 막혀 있으면 메모리에만 저장 |
| 테스트 | Vitest 7개 파일, 82개 테스트 통과(GitHub Actions에서 푸시마다 실행) |
| E2E(Playwright) | 미착수 |

### 0.2 설계 대비 달라진 점
- **첫 화면이 3단계 세금 허브로 바뀜.** 설계(§3)는 양도세 4단계 위저드였지만, 지금 `/`는 `TaxHubPage`이며 취득 → 보유 → 양도 단계 막대(`TaxStageBar`)에서 고르면 해당 계산기를 보여줍니다.
  - 선택한 단계는 주소 `/acquisition/`·`/holding/`·`/transfer/`로 남습니다(끝의 `/`는 nginx가 폴더 주소를 `/`로 301 보내기 때문에 대표 주소로 씀)(예전 `/?tab=…`는 자동으로 바꿔 보냄).
  - **SEO**: 페이지별 제목·설명·키워드·robots·canonical·OG·JSON-LD는 `src/seo/pages.ts` 한 곳에서 관리합니다. 화면에서는 `usePageMeta()`(Layout)가 주소마다 `<head>`를 바꾸고, 빌드 때 `vite.config.ts`의 `seoPlugin`이 공개 페이지마다 `dist/<경로>/index.html`(메타태그 포함)과 `dist/sitemap.xml`을 만듭니다. `/history`·`/result`는 HTML에 noindex를 넣어 검색에서 뺍니다(`public/robots.txt`로 막으면 noindex를 읽지 못하므로 `/api/`만 막습니다). 계산기 아래 예시 표·질문과 검색엔진용 HTML 본문은 `src/seo/guide.ts` 한 곳에서 관리합니다. 새 공개 페이지를 추가하면 `PUBLIC_PAGES`에 넣으세요.
  - **PWA(앱 설치·오프라인)**: `public/site.webmanifest`(standalone, 양도세·보유세·취득세 바로가기)와 `index.html`의 iOS 메타태그. 빌드 때 `vite.config.ts`의 `pwaPlugin`이 `src/pwa/serviceWorker.ts`로 `dist/sw.js`를 만들고, `src/pwa/register.ts`가 운영 빌드에서만 등록합니다. 페이지는 네트워크 먼저(실패 시 캐시), `/assets/`는 캐시 먼저, `/api/`는 건드리지 않습니다. 운영은 계산이 브라우저 안에서 돌아(목업 API) 한 번 연 뒤에는 오프라인에서도 계산됩니다. 헤더 '앱 설치' 버튼은 설치 가능할 때만 보이고(아이폰은 '홈 화면에 추가' 안내), 새 배포는 사용자가 다음에 앱을 열 때 반영됩니다. public 폴더에 아이콘을 추가하면 `PUBLIC_PRECACHE`에도 넣으세요.
  - 세 계산기를 모두 마운트해 두고 선택한 것만 보여주므로, 탭을 오가도 입력이 유지됩니다.
  - 이력의 "다시 계산"이나 결과의 "조건 수정"으로 들어오면(`location.state`) 양도 탭이 열립니다.
- **취득세·보유세 계산기 추가**(설계에 없던 기능). 두 계산은 **프론트 전용 TS 엔진**으로만 계산합니다(백엔드 API 없음).
- 기존 양도세 위저드(`features/calculator/`)와 이를 위해 만든 컴포넌트(`MoneyInput`, `RadioCard`, `Stepper`, `Toggle`, `TaxBreakdown`, `useSessionDraft`)는 2026-12-13에 **삭제했습니다**. §3과 §7의 위저드 명세는 설계 기록으로만 남아 있습니다.

### 0.3 라우트 (`src/App.tsx`)
| 경로 | 컴포넌트 | 내용 |
|---|---|---|
| `/` | `features/taxes/TaxHubPage` | 취득세·보유세·양도세 계산기 |
| `/result` | `features/result/ResultPage` | 마지막 양도세 계산 결과와 단계별 계산 과정 |
| `/history` | `features/history/HistoryPage` | 이력 목록(검색, 자산 필터, 페이지당 20건, 제목 수정, 삭제) |
| `/history/:id` | `features/history/HistoryDetailPage` | 이력 상세 |
| `/rules` | `features/rules/RulesPage` | 세율 안내(탭: 기본세율 / 단기·중과세율 / 장기보유특별공제 / 기준값) |
| `*` | `features/NotFoundPage` | 404 |

공통 레이아웃(`components/Layout.tsx`): 헤더 메뉴(모바일 햄버거), 다크 모드 토글(`localStorage: realtax:theme`), 목업 모드 배지, 본문 바로가기 링크, 면책 푸터.

### 0.4 세금 계산기 (`src/features/taxes/`)
| 계산기 | 엔진 | 주요 내용 |
|---|---|---|
| 취득세 `acquisition/` | `acquisition/engine.ts` | 개인 유상취득(매매). 주택·오피스텔(4%), 보유 주택 수(1~4+), 조정대상지역, 일시적 2주택, 85㎡ 초과(농특세), 생애최초 감면. 취득세 + 지방교육세 + 농어촌특별세 |
| 보유세 `holding/` | `holding/engine.ts` | 재산세(7·9월) + 종합부동산세(12월). 2026~2029년 표. 2026년은 현행법, 2027년 이후는 **2026 세제개편안(2026.12.2 국회 통과)** 기준(공정시장가액비율은 시행령 예정값) |
| 양도세 `transfer/` | `transfer/engine.ts` → `api/mock/engine.ts` | 간단 입력(연 단위 기간)을 양도세 엔진 요청으로 바꿔 계산. 올해, 1·2·3년 뒤 양도를 비교. 2027년 이후는 개편안(기본공제, 장특공, 중과 단계) 적용 |

공용 컴포넌트:
- `FormulaTable`: 공식 칩과 연도별 비교 표. 기준 열과 값이 다른 칸은 노란색으로 표시합니다.
- `TaxStageBar`: 단계별 세액 합계를 표시합니다.

양도세 계산 결과는 `SaveModal`로 이력에 저장할 수 있습니다.

### 0.5 API 계층 (`src/api/`)
- `client.ts`: fetch 래퍼(타임아웃 10초)와 `ApiError`(백엔드 오류 형식 §3.7). `USE_MOCK`이면 `setTransport`로 목업 transport로 바꿔 끼웁니다.
- `hooks.ts`: TanStack Query 훅. `usePreviewCalculation`, `useSaveCalculation`, `useCalculations`, `useCalculation`, `useUpdateCalculation`, `useDeleteCalculation`, `useTaxRules`, `useRegions` 등이 있습니다.
- `mock/server.ts`: 백엔드 `/api/v1` 경로를 모두 흉내 냅니다(`/health`, `/calculations[/preview|/:id]`, `/tax-rules[/current]`, `/regulated-areas/regions|check`).
- `mock/engine.ts`: 백엔드 Python 엔진(`app/services/tax`)을 TS로 옮긴 것입니다.
- `mock/data.ts`: DB 시드와 같은 세율 데이터입니다.

### 0.6 공통 컴포넌트 (`src/components/`)
`AmountText`, `Checkbox`, `ConfirmDialog`, `DateInput`, `EokInput`(억 단위 입력), `ErrorBoundary`, `Field`, `Layout`, `Modal`, `NumberStepper`, `SegmentedControl`, `Spinner`, `Toast`, `Tooltip`, `useRovingKeys`(키보드 탐색)

### 0.7 환경 변수
| 파일 | `VITE_API_MOCK` | `VITE_API_BASE_URL` | 비고 |
|---|---|---|---|
| `.env.development` | `true` | (기본 `/api/v1`) | `npm run dev` |
| `.env.production` | `true` | `/api/v1` | `npm run build`(운영). 백엔드 API가 완성되면 `false`로 바꿉니다 |
| `.env.example` | `true` | `/api/v1` | 예시 |

### 0.8 남은 작업
- 백엔드 계산·이력 API가 완성되면 `VITE_API_MOCK=false`로 전환하고, 이력을 서버 DB로 옮기기
- Playwright E2E
- `openapi-typescript`로 API 타입 자동 생성(`npm run gen:api`). 지금은 `api/types.ts`를 손으로 관리합니다

---

## 1. 개요

| 항목 | 내용 |
|---|---|
| 프레임워크 | React 18 이상 + TypeScript (`strict: true`) |
| 빌드 | Vite |
| 라우팅 | React Router v6 |
| 서버 상태 | TanStack Query v5 |
| 폼·검증 | React Hook Form + Zod (`@hookform/resolvers/zod`) |
| 스타일 | Tailwind CSS |
| 날짜 | `date-fns` |
| 아이콘 | `lucide-react` |
| API 타입 | `openapi-typescript`로 백엔드 `/openapi.json`에서 생성 → `src/api/schema.d.ts` |
| 테스트 | Vitest + React Testing Library, Playwright(E2E) |

### 1.1 역할 분담 원칙
- **세액 계산은 하지 않습니다.** 계산은 전부 백엔드 API(`POST /calculations/preview`)가 맡습니다.
- 프론트엔드는 ① 입력 수집과 검증, ② 조건에 따라 입력 항목 보이기/숨기기, ③ 결과와 계산 과정 표시, ④ 이력 관리를 맡습니다.
- 입력 검증은 사용자 편의를 위한 1차 검증입니다. 최종 검증은 백엔드가 하고, 백엔드 422 오류의 `details[].field`를 해당 입력란 오류로 표시합니다.

---

## 2. 화면 구성과 라우팅

| 경로 | 화면 | 설명 |
|---|---|---|
| `/` | 계산기 | 단계별 입력 위저드 |
| `/result` | 계산 결과 | 방금 계산한 결과(저장 전). 새로고침에 대비해 입력값을 `sessionStorage`에 보관 |
| `/history` | 계산 이력 | 저장한 계산 목록 |
| `/history/:id` | 이력 상세 | 저장된 결과 보기 + "이 조건으로 다시 계산" |
| `/rules` | 세율 안내 | 현재 적용 세율표·공제율표 |
| `*` | 404 | |

### 2.1 공통 레이아웃
```
┌───────────────────────────────────────────────────┐
│ RealTax   [계산기] [계산 이력] [세율 안내]   🌙   │  ← 헤더(모바일은 햄버거 메뉴)
├───────────────────────────────────────────────────┤
│                                                   │
│                  페이지 콘텐츠                     │  ← 최대 너비 960px, 가운데 정렬
│                                                   │
├───────────────────────────────────────────────────┤
│ ⓘ 본 계산기는 참고용이며 실제 세액과 다를 수 있습니다. │  ← 푸터(면책 고지, 항상 표시)
└───────────────────────────────────────────────────┘
```
- 라이트/다크 모드: 시스템 설정을 따르고, 헤더 토글로 바꿀 수 있습니다. 선택값은 `localStorage`에 저장합니다(접근 실패 시 무시).

---

## 3. 계산기 화면 (`/`)

### 3.1 위저드 단계

입력이 많아서 4단계 위저드로 나눕니다. 상단에 진행 표시줄(Stepper)을 둡니다.

```
 ①자산 정보 ─── ②금액 정보 ─── ③보유·거주 ─── ④확인
```

- 단계를 넘어갈 때 **그 단계 필드만** 검증합니다(`trigger(fields)`).
- 완료한 단계는 Stepper를 눌러 바로 돌아갈 수 있습니다.
- 입력값은 단계를 오가도 유지되고, 작성 중인 값은 `sessionStorage`에 자동 저장합니다(새로고침 대비).
- 데스크톱(≥1024px)에서는 오른쪽에 **입력 요약 패널**을 고정해서 지금까지 입력한 값을 보여줍니다.

#### ① 자산 정보

| 필드 | UI | 노출 조건 | 비고 |
|---|---|---|---|
| asset_type | 카드형 라디오 5개(주택/조합원입주권/분양권/토지/건물) | 항상 | 아이콘 + 짧은 설명 |
| acquisition_cause | 세그먼트 버튼(매매/신축·분양/상속/증여) | 항상 | |
| is_unregistered | 체크박스 "미등기 상태로 양도" | 항상 | 체크하면 경고 배너: "미등기 양도는 70% 세율이 적용됩니다." |
| is_non_business_land | 토글 "비사업용 토지" | `LAND` | ⓘ 툴팁: 비사업용 토지 설명 |

#### ② 금액 정보

| 필드 | UI | 노출 조건 | 비고 |
|---|---|---|---|
| acquisition_price | 금액 입력(`MoneyInput`) | 항상 | |
| transfer_price | 금액 입력 | 항상 | 12억 초과 + 주택이면 안내: "1세대1주택이어도 12억 초과분은 과세됩니다." |
| expenses.* | 금액 입력 5개(취득세/중개수수료/법무사 등/자본적 지출/기타) | 항상 | 접기/펼치기 영역, 합계 실시간 표시. 자본적 지출에 ⓘ "인정되는 항목 예시" 툴팁 |
| ownership_ratio | 숫자 입력 + `%` | 항상 | 기본 100, "공동명의인가요?" 체크 시 노출 |
| 취득세 자동 추정 | 보조 버튼 "취득세 대략 계산" | 선택 | (선택 기능) 취득가액의 1~3% 범위를 안내만 하고, 값은 사용자가 확정 |

#### ③ 보유·거주

| 필드 | UI | 노출 조건 | 비고 |
|---|---|---|---|
| acquisition_date | 날짜 선택 | 항상 | 라벨 옆 ⓘ "잔금일과 등기접수일 중 빠른 날" |
| transfer_date | 날짜 선택 | 항상 | 기본값 오늘. 미래 날짜 허용(예상 계산) |
| decedent_acquisition_date | 날짜 선택 | `INHERITANCE` | "피상속인(돌아가신 분)이 취득한 날" |
| 보유기간 표시 | 읽기 전용 배지 | 두 날짜 입력 후 | 예: "보유기간 10년 1개월" (표시용, `date-fns`로 계산) |
| house_count | 스테퍼(−/+) 1~10 | `HOUSE`, `OCCUPANCY_RIGHT` | "양도하는 주택을 포함한 세대 전체 주택 수(입주권·분양권 포함)" |
| 소재지(시·도/시·군·구) | 드롭다운 2개 | `HOUSE`, `OCCUPANCY_RIGHT` | 선택하면 조정대상지역 자동 조회(§3.3) |
| is_regulated_at_acquisition | 토글 | 위와 같음 | 자동 조회값으로 채우되, 사용자가 수정 가능 |
| is_regulated_at_transfer | 토글 | 위와 같음 | 위와 같음 |
| residence_months | 년/개월 입력 2칸 → 개월로 변환 | `HOUSE` | "거주기간 계산 도우미"(전입일·전출일 여러 구간 입력 → 합산) 모달 제공 |
| is_temporary_two_house | 토글 | `HOUSE` 이고 `house_count == 2` | "새 집을 산 뒤 기존 집을 파는 경우" |
| new_house_acquisition_date | 날짜 선택 | 위 토글이 켜짐 | 처분기한(신규 취득일 + 3년)을 바로 아래에 안내 |
| surcharge_excluded | 체크박스 | `HOUSE`, `house_count >= 2`, 양도 시 조정지역 | "중과 배제 주택에 해당(예: 지방 저가주택)" + ⓘ |
| remaining_basic_deduction | 금액 입력 | "올해 다른 부동산을 판 적이 있나요?" 체크 시 | 기본 2,500,000 |

#### ④ 확인
- 입력한 모든 값을 섹션별 표로 보여주고, 섹션마다 [수정] 버튼(해당 단계로 이동)을 둡니다.
- [계산하기] 버튼 → `POST /calculations/preview` → 성공하면 `/result`로 이동합니다.
- 요청 중에는 버튼을 비활성화하고 스피너를 표시합니다.

### 3.2 Zod 스키마 요약 (`features/calculator/schema.ts`)

```ts
const expensesSchema = z.object({
  acquisition_tax: money, brokerage_fee: money, legal_fee: money,
  capital_expenditure: money, other: money,
});

export const calcSchema = z.object({
  asset_type: z.enum(['HOUSE','OCCUPANCY_RIGHT','PRESALE_RIGHT','LAND','BUILDING']),
  acquisition_cause: z.enum(['PURCHASE','NEW_BUILD','INHERITANCE','GIFT']),
  acquisition_date: isoDate,
  transfer_date: isoDate,
  decedent_acquisition_date: isoDate.nullable(),
  acquisition_price: money,
  transfer_price: money.refine(v => v > 0, '양도가액을 입력하세요.'),
  expenses: expensesSchema,
  ownership_ratio: z.number().gt(0).max(100),
  house_count: z.number().int().min(1).max(99),
  is_regulated_at_acquisition: z.boolean(),
  is_regulated_at_transfer: z.boolean(),
  residence_months: z.number().int().min(0),
  is_temporary_two_house: z.boolean(),
  new_house_acquisition_date: isoDate.nullable(),
  surcharge_excluded: z.boolean(),
  is_non_business_land: z.boolean(),
  is_unregistered: z.boolean(),
  remaining_basic_deduction: money.max(2_500_000),
}).superRefine((v, ctx) => {
  // backend.md §3.2 검증 규칙 V1, V6, V7, V9, V10과 같은 규칙을 구현
});
```
- `money = z.number().int().min(0).max(1_000_000_000_000)`
- 숨겨진 필드는 제출 전에 기본값으로 되돌립니다. 예를 들어 `asset_type`이 `LAND`가 아니면 `is_non_business_land = false`로 보냅니다. 화면에 안 보이는 값이 계산에 섞이지 않게 하기 위해서입니다.

### 3.3 조정대상지역 자동 조회
1. 앱이 시작될 때 `GET /regulated-areas/regions`를 한 번 받아서 캐싱합니다(`staleTime: Infinity`).
2. 소재지와 취득일을 선택하면 `GET /regulated-areas/check?date=취득일`, 양도일을 선택하면 `?date=양도일`을 호출합니다.
3. 결과로 토글을 채우고, 옆에 "자동 조회됨 · 지정일 2017-08-03" 같은 작은 문구를 붙입니다.
4. 사용자가 토글을 직접 바꾸면 "직접 수정함"으로 표시하고, 이후에는 자동 조회값으로 덮어쓰지 않습니다.
5. 조회에 실패하면 토글을 그대로 두고 "자동 조회에 실패했습니다. 직접 선택해 주세요."를 표시합니다.

---

## 4. 결과 화면 (`/result`, `/history/:id`)

### 4.1 레이아웃
```
┌─────────────────────────────────────────────────┐
│  총 납부 예상 세액                                │
│  4,009,500원                (약 401만 원)        │
│  양도소득세 3,645,000 + 지방소득세 364,500         │
│  실효세율 0.46% · 신고기한 2026-06-30            │
│  [💾 저장] [✏️ 조건 수정] [🖨 인쇄]                │
├─────────────────────────────────────────────────┤
│  🏷 1세대1주택 고가주택 (12억 초과분 과세)          │  ← 비과세/중과/단기 등 상태 배지
├─────────────────────────────────────────────────┤
│  계산 과정                                        │
│  ① 양도차익            880,000,000원  ▸          │  ← 펼치면 formula, note 표시
│  ② 고가주택 안분        176,000,000원  ▸          │
│  ③ 장기보유특별공제    −140,800,000원  (80%) ▸    │
│  ④ 양도소득금액          35,200,000원             │
│  ⑤ 기본공제             −2,500,000원             │
│  ⑥ 과세표준             32,700,000원             │
│  ⑦ 산출세액              3,645,000원  (15%) ▸     │
│  ⑧ 지방소득세              364,500원             │
├─────────────────────────────────────────────────┤
│  세율 비교 (해당할 때만)                          │
│  기본세율 15%        5,865,000원                  │
│  단기세율 70%       33,250,000원  ✔ 적용          │
├─────────────────────────────────────────────────┤
│  ⚠ 참고 사항 (warnings 목록)                     │
├─────────────────────────────────────────────────┤
│  면책 고지 (disclaimer)                          │
└─────────────────────────────────────────────────┘
```

### 4.2 동작
- **계산 과정**은 API 응답의 `steps` 배열을 순서대로 렌더링합니다. 단계 이름·순서를 프론트엔드에 하드코딩하지 않습니다(백엔드 단계가 늘어나도 그대로 표시되게).
  - 공제·차감 단계(`LTCG_DEDUCTION`, `BASIC_DEDUCTION`)는 금액 앞에 `−`를 붙이고 다른 색으로 표시합니다. 차감 단계 code 목록만 프론트 상수로 둡니다.
- **비과세**면 큰 금액 자리에 "비과세 · 납부할 세액 0원"을 표시하고, 어떤 요건으로 비과세가 됐는지 `steps[EXEMPTION].note`를 보여줍니다.
- **세율 비교** 카드는 `rate_comparison` 항목이 2개 이상일 때만 표시합니다.
- **저장**: 모달에서 제목(기본값 `"{자산종류 라벨} {양도일}"`)과 메모를 입력 → `POST /calculations` → 성공 토스트 + "이력에서 보기" 링크. 저장한 뒤에는 버튼을 "저장됨"으로 바꿉니다.
- **조건 수정**: 입력값을 그대로 둔 채 `/`의 ④ 확인 단계로 이동합니다.
- **인쇄**: `window.print()`. 인쇄용 CSS(`@media print`)로 헤더·버튼을 숨기고 계산 과정을 모두 펼칩니다.
- `/history/:id`에서는 저장 버튼 대신 [이 조건으로 다시 계산](저장된 `input`을 폼에 채워서 `/`로 이동)과 [삭제] 버튼을 둡니다. 저장 당시 엔진 버전과 세법 규칙 세트 이름을 작게 표시합니다.

---

## 5. 계산 이력 화면 (`/history`)

| 요소 | 설명 |
|---|---|
| 필터 | 자산 종류 셀렉트, 제목 검색(300ms 디바운스) |
| 목록 | 데스크톱은 표(제목, 자산, 양도일, 양도가액, 총 세액, 저장일), 모바일은 카드 |
| 비과세 항목 | 총 세액 자리에 "비과세" 배지 |
| 행 클릭 | `/history/:id`로 이동 |
| 행 메뉴(⋯) | 제목 수정(인라인), 삭제(확인 다이얼로그) |
| 페이지네이션 | 하단, 페이지당 20개. 현재 페이지·필터는 URL 쿼리(`?page=2&asset_type=HOUSE`)에 반영 |
| 빈 상태 | "저장한 계산이 없습니다" + [계산하러 가기] 버튼 |

- 삭제·수정은 TanStack Query `useMutation` 성공 후 `['calculations']` 쿼리를 무효화합니다.

---

## 6. 세율 안내 화면 (`/rules`)

- 상단에 기준일 선택(기본 오늘) → `GET /tax-rules/current?date=`
- 탭 4개
  1. **기본세율**: 과세표준 구간 / 세율 / 누진공제 표
  2. **단기·중과세율**: 단기세율 표, 중과 규칙 표. 한시 배제 중이면 "한시 배제 중 (~2026-05-09)" 배지
  3. **장기보유특별공제**: 일반 표, 1세대1주택 표(보유·거주 2열)
  4. **기준값**: 고가주택 기준, 기본공제, 일시적 2주택 처분기한 등
- 하단에 적용 중인 규칙 세트 이름, 시행일, 근거 링크(`source_url`)를 표시합니다.

---

## 7. 공통 컴포넌트

| 컴포넌트 | 위치 | 설명 |
|---|---|---|
| `MoneyInput` | `components/MoneyInput.tsx` | 아래 §7.1 |
| `DateInput` | `components/DateInput.tsx` | 네이티브 `<input type="date">` 기반, `YYYY-MM-DD` 값 |
| `Stepper` | `components/Stepper.tsx` | 위저드 진행 표시 |
| `Tooltip` | `components/Tooltip.tsx` | ⓘ 아이콘 도움말, 키보드 포커스로도 열림 |
| `Toggle`, `RadioCard`, `SegmentedControl` | `components/` | 폼 컨트롤(React Hook Form `Controller` 연동) |
| `AmountText` | `components/AmountText.tsx` | `4,009,500원` + 선택적으로 `(약 401만 원)` |
| `StepRow` | `features/result/StepRow.tsx` | 계산 과정 한 줄(펼침/접힘) |
| `ConfirmDialog`, `Modal`, `Toast` | `components/` | |
| `ErrorBoundary` | `components/` | 화면 단위 오류 처리 |

### 7.1 `MoneyInput` 요구사항
- 입력하는 동안 천 단위 쉼표를 자동으로 넣습니다(`1500000000` → `1,500,000,000`). 커서 위치가 튀지 않게 처리합니다.
- 입력란 아래에 한글 금액을 표시합니다: `15억 원`, `6억 2,350만 원`.
- 숫자 이외 문자는 무시하고, 붙여넣은 `"15억"`·`"1.5억"`·`"3,000만"` 같은 한글 단위도 해석합니다.
- 오른쪽에 빠른 입력 버튼(`+1억`, `+1천만`, `+1백만`)을 선택 기능으로 둡니다(모바일에서 유용).
- 폼 값은 항상 **정수(number)** 이고, 빈 값은 0입니다.
- `inputMode="numeric"`으로 모바일에서 숫자 키패드를 띄웁니다.

### 7.2 유틸 (`src/lib/`)
| 함수 | 설명 | 예 |
|---|---|---|
| `formatWon(n)` | 쉼표 + 원 | `4009500` → `4,009,500원` |
| `toKoreanUnit(n)` | 한글 단위 | `1500000000` → `15억 원`, `623500000` → `6억 2,350만 원` |
| `parseMoney(str)` | 문자열 → 정수 | `"1.5억"` → `150000000` |
| `formatPeriod(from, to)` | 보유기간 | `10년 1개월` |
| `labelOf(enum, value)` | Enum 한글 라벨 | `HOUSE` → `주택` |
| `formatPercent(str)` | 비율 문자열 → % | `"0.80"` → `80%` |

---

## 8. API 연동

### 8.1 클라이언트 (`src/api/client.ts`)
- `fetch` 래퍼: 기본 경로 `import.meta.env.VITE_API_BASE_URL`(기본 `/api/v1`), JSON 직렬화, 타임아웃 10초(`AbortController`)
- 응답이 2xx가 아니면 백엔드 오류 형식(`{ error: { code, message, details } }`)을 `ApiError` 클래스로 바꿔서 throw

### 8.2 쿼리·뮤테이션 훅 (`src/api/hooks.ts`)
| 훅 | API | 쿼리 키 / 비고 |
|---|---|---|
| `usePreviewCalculation()` | POST `/calculations/preview` | mutation |
| `useSaveCalculation()` | POST `/calculations` | mutation → `['calculations']` 무효화 |
| `useCalculations(params)` | GET `/calculations` | `['calculations', params]`, `placeholderData: keepPreviousData` |
| `useCalculation(id)` | GET `/calculations/:id` | `['calculations', id]` |
| `useUpdateCalculation()` | PATCH | 무효화 |
| `useDeleteCalculation()` | DELETE | 무효화 |
| `useTaxRules(date)` | GET `/tax-rules/current` | `['tax-rules', date]`, `staleTime: 1시간` |
| `useRegions()` | GET `/regulated-areas/regions` | `staleTime: Infinity` |
| `useRegulatedCheck(params)` | GET `/regulated-areas/check` | `enabled`: 소재지·날짜가 모두 있을 때 |

### 8.3 오류 처리
| 상황 | 처리 |
|---|---|
| 422 `VALIDATION_ERROR` | `details[].field`를 `setError(field, message)`로 해당 입력란에 표시하고, 그 필드가 있는 단계로 이동 |
| 409 `RULE_SET_NOT_FOUND` | 양도일 입력란에 "해당 양도일에 적용할 세법 데이터가 없습니다." |
| 404 | 이력 상세에서 "삭제되었거나 없는 계산입니다." + 목록으로 이동 버튼 |
| 네트워크 오류·타임아웃 | 토스트 "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요." + [다시 시도] |
| 500 | 토스트 "일시적인 오류가 발생했습니다." |

---

## 9. 상태 관리

| 상태 | 저장 위치 |
|---|---|
| 서버 데이터(이력, 세율, 지역) | TanStack Query 캐시 |
| 위저드 입력값 | React Hook Form + `sessionStorage` 자동 저장 (`realtax:draft`) |
| 방금 계산한 결과 | Context(`CalculationContext`) + `sessionStorage` (`realtax:lastResult`) |
| 테마 | `localStorage` (`realtax:theme`) |

- 별도 전역 상태 라이브러리(Redux 등)는 쓰지 않습니다.
- `sessionStorage`/`localStorage` 읽기·쓰기는 모두 `try/catch`로 감쌉니다(사생활 보호 모드 등에서 실패해도 앱은 정상 동작해야 함).

---

## 10. 디자인 가이드

| 항목 | 기준 |
|---|---|
| 기본 글꼴 | Pretendard (없으면 시스템 sans-serif) |
| 숫자 | `font-variant-numeric: tabular-nums` — 금액 열의 자릿수를 맞춤 |
| 색상 | 주색 파랑 계열 1가지, 차감 금액은 초록, 경고는 주황, 오류는 빨강. 색에만 의존하지 않고 아이콘·문구를 함께 사용 |
| 테마 | CSS 변수로 색상 토큰을 정의하고, 다크 모드에서 다시 정의 |
| 반응형 | 모바일(<640px) 한 열, 태블릿 한 열 + 넓은 여백, 데스크톱(≥1024px) 입력 + 요약 패널 두 열. 좌우 여백 16px 이상, 가로 스크롤 없음 |
| 금액 강조 | 결과 화면 총 세액은 가장 큰 글씨(32px 이상) |

### 10.1 접근성
- 모든 입력란에 `<label>` 연결, 오류 메시지는 `aria-describedby`로 연결
- 위저드 단계를 이동할 때 새 단계 제목으로 포커스 이동
- 키보드만으로 전체 흐름(입력 → 계산 → 저장)을 진행할 수 있어야 함
- 색 대비 WCAG AA 이상

---

## 11. 디렉터리 구조

```
frontend/src/
├── main.tsx                 # QueryClientProvider, Router
├── App.tsx                  # 레이아웃, 라우트
├── api/
│   ├── client.ts
│   ├── hooks.ts
│   └── schema.d.ts          # openapi-typescript 생성물(직접 수정 금지)
├── components/              # 공통 UI (§7)
├── features/
│   ├── calculator/
│   │   ├── CalculatorPage.tsx
│   │   ├── steps/AssetStep.tsx
│   │   ├── steps/AmountStep.tsx
│   │   ├── steps/PeriodStep.tsx
│   │   ├── steps/ReviewStep.tsx
│   │   ├── ResidenceHelperModal.tsx
│   │   ├── SummaryPanel.tsx
│   │   ├── schema.ts
│   │   └── defaults.ts
│   ├── result/
│   │   ├── ResultPage.tsx
│   │   ├── ResultView.tsx   # /result와 /history/:id가 함께 사용
│   │   ├── StepRow.tsx
│   │   ├── RateComparison.tsx
│   │   └── SaveModal.tsx
│   ├── history/
│   │   ├── HistoryPage.tsx
│   │   └── HistoryDetailPage.tsx
│   └── rules/RulesPage.tsx
├── hooks/                   # useSessionDraft, useTheme 등
├── lib/                     # format.ts, money.ts, period.ts, labels.ts
└── types/
```

---

## 12. 테스트

### 12.1 단위 (Vitest)
- `toKoreanUnit`, `parseMoney`, `formatPeriod`: 경계값 포함 표 기반 테스트(0, 9,999, 10,000, 1억, 12억, 1조)
- `calcSchema`: V1·V6·V7·V9·V10 규칙 각각 실패/성공 케이스
- `MoneyInput`: 입력·붙여넣기·커서 위치
- `StepRow`: 차감 단계 `−` 표시, 펼침 동작

### 12.2 E2E (Playwright, 백엔드는 테스트 DB로 실행)
| # | 시나리오 | 확인 |
|---|---|---|
| E1 | backend.md TC-02(고가 1주택) 입력 → 계산 | 총 세액 `4,009,500원`, 장특공 `80%` 표시 |
| E2 | TC-01(전액 비과세) | "비과세" 표시, 세액 0원 |
| E3 | TC-04(단기) | 세율 비교 카드에 단기세율 "적용" 표시 |
| E4 | 계산 → 저장 → 이력 목록 → 상세 → 삭제 | 각 화면 전환과 목록 반영 |
| E5 | 양도일을 취득일보다 앞으로 입력 | 해당 입력란에 오류, 다음 단계로 못 넘어감 |
| E6 | 모바일 뷰포트(375px)에서 E1 | 가로 스크롤 없음, 모든 버튼 접근 가능 |
