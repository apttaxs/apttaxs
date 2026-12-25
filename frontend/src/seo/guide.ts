/**
 * 계산기 아래 설명(예시 표 + 자주 묻는 질문)의 단일 출처.
 *
 * - 화면: PageGuide 컴포넌트가 계산기 아래에 보여 줍니다.
 * - 빌드: vite.config.ts seoPlugin이 같은 글을 HTML 본문에 미리 넣습니다(JS를 실행하지 않는 검색엔진용).
 * 양쪽이 같은 함수를 쓰므로 검색엔진이 읽는 글과 사람이 보는 글이 항상 같습니다.
 * 예시 금액은 계산기와 같은 엔진으로 계산합니다(직접 적지 않음).
 *
 * 브라우저와 Node(빌드) 양쪽에서 쓰므로 DOM·React를 import하지 않습니다.
 * HTML은 이 파일의 고정 문구로만 만듭니다(사용자 입력을 넣지 말 것).
 */
import { calcHoldingYears, type HoldingInput } from '../features/taxes/holding/engine';
import { calcTransferYears, TRANSFER_DEFAULTS, type TransferInput } from '../features/taxes/transfer/engine';
import { TABLE_YEARS } from '../features/taxes/types';
import { pageUrl, PUBLIC_PAGES, type PageMeta } from './pages';

const EOK = 100_000_000;

/** 만 원 단위 반올림: 123456789 → "1억 2,346만 원" */
function won(n: number): string {
  const v = Math.round(n / 10_000);
  if (v === 0) return '0원';
  const eok = Math.floor(v / 10_000);
  const man = v % 10_000;
  return `${[eok ? `${eok.toLocaleString('ko-KR')}억` : '', man ? `${man.toLocaleString('ko-KR')}만` : ''].filter(Boolean).join(' ')} 원`;
}

// ───────────────────────── 예시 계산 ─────────────────────────

/** 1주택, 세액공제 없음(60세 미만·보유 5년 미만) */
function holdingTotals(priceEok: number, residing: boolean): number[] {
  const input: HoldingInput = {
    houseCount: 1, totalPrice: priceEok * EOK, residing, residingPrice: 0, adjusted: false, age: 50, holdingYears: 0, residenceYears: 0,
  };
  return calcHoldingYears(input).map((r) => r.total);
}

/** 1주택, 10억에 사서 20억에 팔 때. 2026년에 보유 10년(기준일을 고정해 빌드한 해와 관계없이 같은 값) */
function transferTotals(v: Partial<TransferInput>): number[] {
  const input: TransferInput = { ...TRANSFER_DEFAULTS, transferPrice: 20 * EOK, acquisitionPrice: 10 * EOK, holdingYears: 10, ...v };
  return calcTransferYears(input, '2026-12-01').map((r) => r.total);
}

interface Guide {
  title: string;
  lead: string;
  rowHead: string;
  rows: { label: string; values: number[] }[];
  note: string;
  faq: { q: string; a: string }[];
}

function holdingGuide(): Guide {
  const live15 = holdingTotals(15, true);
  const away15 = holdingTotals(15, false);
  return {
    title: '공시가격별 1주택 보유세, 2027년에 얼마나 달라지나',
    lead: '국회를 통과한 종부세 개편을 반영해 재산세와 종부세를 더한 1년 보유세입니다.',
    rowHead: '공시가격',
    rows: [
      { label: '15억 · 거주', values: live15 },
      { label: '15억 · 비거주', values: away15 },
      { label: '20억 · 거주', values: holdingTotals(20, true) },
      { label: '20억 · 비거주', values: holdingTotals(20, false) },
      { label: '30억 · 거주', values: holdingTotals(30, true) },
      { label: '30억 · 비거주', values: holdingTotals(30, false) },
    ],
    note: '1세대 1주택 단독명의, 60세 미만, 보유 5년 미만, 공시가격이 그대로라고 본 예시입니다.',
    faq: [
      {
        q: '비거주 1주택 종부세는 어떻게 바뀌나요?',
        a: '2027년에도 기본공제는 12억 원 그대로입니다. 다만 공시가격이 14억 원 이하면 종부세가 없습니다. 실거주 1주택은 기본공제가 14억 원으로 늘어납니다.',
      },
      {
        q: '공시가격 15억 아파트 보유세는 얼마인가요?',
        a: `위 예시 조건에서 2026년 ${won(live15[0])}입니다. 2027년에는 살고 있으면 ${won(live15[1])}, 살지 않으면 ${won(away15[1])}입니다.`,
      },
      {
        q: '2027년 종부세는 어떻게 계산하나요?',
        a: '(공시가격 − 기본공제) × 공정시장가액비율로 과세표준을 구하고, 세율을 곱한 뒤 재산세 중복분과 세액공제를 뺍니다. 여기에 재산세를 더하면 1년 보유세입니다.',
      },
      {
        q: '2주택 이상이면 종부세 공제가 얼마인가요?',
        a: '2026년은 9억 원입니다. 2027년부터는 4억 원에 5억 원 × (사는 집 공시가격 ÷ 전체 공시가격)을 더합니다. 어느 집에도 살지 않으면 4억 원입니다.',
      },
    ],
  };
}

function transferGuide(): Guide {
  const away = transferTotals({ residenceYears: 0 });
  return {
    title: '거주 기간별 1주택 양도세, 언제 팔면 얼마나 달라지나',
    lead: '10억 원에 사서 20억 원에 팔 때 내는 세금입니다. 국회를 통과한 장특공제 개편을 반영했습니다.',
    rowHead: '거주 기간',
    rows: [
      { label: '10년 · 계속 거주', values: transferTotals({ residenceYears: 10, livingNow: true }) },
      { label: '2년 거주', values: transferTotals({ residenceYears: 2 }) },
      { label: '비거주', values: away },
    ],
    note: '1세대 1주택 단독명의, 살 때 비조정지역, 2026년에 보유 10년, 필요경비 0원으로 본 예시입니다. 지방소득세를 포함합니다.',
    faq: [
      {
        q: '비거주 1주택도 양도세 비과세가 되나요?',
        a: `살 때 조정대상지역이 아니었다면 2년 이상 보유만으로 양도가액 12억 원까지 비과세입니다. 조정대상지역에서 샀다면 보통 2년 이상 살아야 합니다. 12억 원을 넘으면 장특공제가 줄어드는 만큼 세금이 늘어, 위 예시에서는 2026년 ${won(away[0])}에서 2029년 ${won(away[3])}이 됩니다.`,
      },
      {
        q: '장특공제 개편으로 무엇이 바뀌나요?',
        a: '1주택 공제율이 거주 중심으로 바뀝니다. 2027년까지는 1년에 보유 4% + 거주 4%, 2028년은 보유 2% + 거주 6%, 2029년부터는 거주 8%만 인정됩니다. 최대 80%는 같습니다.',
      },
      {
        q: '장기보유특별공제에 한도가 생기나요?',
        a: '네. 2028년에 팔면 20억 원, 2029년부터는 10억 원까지만 공제됩니다. 2027년까지는 한도가 없습니다.',
      },
      {
        q: '조정대상지역 다주택자 중과세율은 어떻게 되나요?',
        a: '기본세율에 더하는 비율이 2주택은 2027년 5%p, 2028년 10%p, 2029년부터 20%p입니다. 3주택 이상은 10%p, 15%p, 30%p입니다. 2026년 5월 10일부터 12월 31일 사이에 팔고 2027년에 신고해도 2027년 비율이 적용됩니다.',
      },
    ],
  };
}

const GUIDES: Record<string, () => Guide> = { '/holding': holdingGuide, '/transfer': transferGuide };

// ───────────────────────── HTML ─────────────────────────

function render(g: Guide): string {
  const cell = 'whitespace-nowrap px-3 py-2 text-right tabular-nums';
  const head = TABLE_YEARS.map((y) => `<th scope="col" class="${cell} font-semibold">${y}년</th>`).join('');
  const rows = g.rows
    .map((r) => `<tr class="border-t border-border"><th scope="row" class="whitespace-nowrap px-3 py-2 text-left font-medium">${r.label}</th>${r.values.map((v) => `<td class="${cell}">${won(v)}</td>`).join('')}</tr>`)
    .join('');
  const faq = g.faq
    .map((f) => `<details class="border-t border-border py-3"><summary class="cursor-pointer text-sm font-semibold">${f.q}</summary><p class="mt-2 text-sm text-subtle">${f.a}</p></details>`)
    .join('');
  return (
    `<h2 class="text-lg font-bold">${g.title}</h2><p class="mt-1 text-sm text-subtle">${g.lead}</p>` +
    `<div class="mt-3 overflow-x-auto rounded-xl border border-border bg-surface"><table class="w-full text-sm"><thead class="bg-muted"><tr><th scope="col" class="px-3 py-2 text-left font-semibold">${g.rowHead}</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>` +
    `<p class="mt-2 text-xs text-subtle">${g.note}</p>` +
    `<h2 class="mb-2 mt-8 text-lg font-bold">자주 묻는 질문</h2>${faq}`
  );
}

const cache = new Map<string, string>();

/** 그 페이지의 설명 HTML. 설명이 없는 페이지는 빈 문자열 */
export function guideHtml(path: string): string {
  const make = GUIDES[path];
  if (!make) return '';
  let html = cache.get(path);
  if (html === undefined) cache.set(path, (html = render(make())));
  return html;
}

/** 빌드용: 계산기가 뜨기 전 <div id="root"> 안에 넣을 본문. React가 시작되면 실제 화면으로 바뀝니다. */
export function renderBody(meta: PageMeta): string {
  const links = PUBLIC_PAGES.filter((p) => p.path !== meta.path)
    .map((p) => `<li><a href="${pageUrl(p.path)}">${p.heading}</a></li>`)
    .join('');
  return (
    `<main class="mx-auto w-full max-w-wide px-4 py-6 sm:py-8"><h1 class="text-2xl font-bold sm:text-3xl">${meta.heading}</h1>` +
    `<p class="mt-1 text-sm text-subtle">${meta.description}</p><div class="mt-8">${guideHtml(meta.path)}</div>` +
    `<nav aria-label="다른 계산기" class="mt-8 text-sm"><ul>${links}</ul></nav></main>`
  );
}
