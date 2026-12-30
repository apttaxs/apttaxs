/**
 * 계산기 아래 설명(예시 표 + 자주 묻는 질문)과 글 페이지(세율 안내·소개·개인정보처리방침)의 단일 출처.
 *
 * - 화면: PageGuide 컴포넌트가 계산기 아래에 보여 줍니다.
 * - 빌드: vite.config.ts seoPlugin이 같은 글을 HTML 본문에 미리 넣습니다(JS를 실행하지 않는 검색엔진용).
 * 양쪽이 같은 함수를 쓰므로 검색엔진이 읽는 글과 사람이 보는 글이 항상 같습니다.
 * 예시 금액은 계산기와 같은 엔진으로 계산합니다(직접 적지 않음).
 *
 * 브라우저와 Node(빌드) 양쪽에서 쓰므로 DOM·React를 import하지 않습니다.
 * HTML은 이 파일의 고정 문구로만 만듭니다(사용자 입력을 넣지 말 것).
 */
import { RULE_SETS } from '../api/mock/data';
import { calcAcquisition, FIRST_HOME_PRICE_LIMIT, FIRST_HOME_REDUCTION_LIMIT } from '../features/taxes/acquisition/engine';
import { calcHoldingYears, type HoldingInput } from '../features/taxes/holding/engine';
import { calcTransferYears, ltcgRule, REFORM, surchargeAddFor, TRANSFER_DEFAULTS, type TransferInput } from '../features/taxes/transfer/engine';
import { pct, TABLE_YEARS } from '../features/taxes/types';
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
    lead: '세제개편안을 반영해 재산세와 종부세를 더한 1년 보유세입니다.',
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
        a: '2027년에도 기본공제는 12억 원 그대로입니다. 다만 공시가격이 14억 원 이하면 종부세가 없습니다. 실거주 1주택은 기본공제가 14억 원으로 늘어납니다. <a class="text-primary underline" href="/guide/non-resident-one-house/">자세히 보기</a>',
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
        a: '2026년은 9억 원입니다. 2027년부터는 4억 원에 5억 원 × (사는 집 공시가격 ÷ 전체 공시가격)을 더합니다. 어느 집에도 살지 않으면 4억 원입니다. 공시가격을 모두 더해 9억 원 이하면 종부세가 없습니다.',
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

// ───────────────────────── HTML 조각 ─────────────────────────

const h2 = (t: string) => `<h2 class="mt-8 text-lg font-bold">${t}</h2>`;
const p = (t: string) => `<p class="mt-2 text-sm leading-relaxed text-subtle">${t}</p>`;
const ul = (items: string[]) => `<ul class="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-subtle">${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;
const link = (href: string, text: string) => `<a class="text-primary underline" href="${href}">${text}</a>`;
const note = (t: string) => `<p class="mt-2 text-xs text-subtle">${t}</p>`;

function table(head: string[], rows: string[][]): string {
  const cell = 'whitespace-nowrap px-3 py-2 text-right tabular-nums';
  const th = head.map((t, i) => `<th scope="col" class="${i ? cell : 'px-3 py-2 text-left'} font-semibold">${t}</th>`).join('');
  const body = rows
    .map(([label, ...v]) => `<tr class="border-t border-border"><th scope="row" class="whitespace-nowrap px-3 py-2 text-left font-medium">${label}</th>${v.map((t) => `<td class="${cell}">${t}</td>`).join('')}</tr>`)
    .join('');
  return `<div class="mt-3 overflow-x-auto rounded-xl border border-border bg-surface"><table class="w-full text-sm"><thead class="bg-muted"><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
}

const faqHtml = (faq: { q: string; a: string }[]) =>
  `<h2 class="mb-2 mt-8 text-lg font-bold">자주 묻는 질문</h2>` +
  faq
    .map((f) => `<details class="border-t border-border py-3"><summary class="cursor-pointer text-sm font-semibold">${f.q}</summary><p class="mt-2 text-sm text-subtle">${f.a}</p></details>`)
    .join('');

const YEARS = TABLE_YEARS.map((y) => `${y}년`);

function render(g: Guide): string {
  return (
    `<h2 class="text-lg font-bold">${g.title}</h2><p class="mt-1 text-sm text-subtle">${g.lead}</p>` +
    table([g.rowHead, ...YEARS], g.rows.map((r) => [r.label, ...r.values.map(won)])) +
    note(g.note) +
    faqHtml(g.faq)
  );
}

// ───────────────────────── 홈·취득세 ─────────────────────────

function homeHtml(): string {
  return (
    `<h2 class="text-lg font-bold">같은 집도 해마다 세금이 달라집니다</h2>` +
    p('2026년 12월 국회를 통과한 세제개편으로 보유세와 양도세가 2029년까지 단계적으로 바뀝니다. 1주택자가 그 집에 사는지에 따라 차이가 커집니다.') +
    table(
      ['1주택 예시', ...YEARS],
      [
        ['보유세 · 거주', ...holdingTotals(20, true).map(won)],
        ['보유세 · 비거주', ...holdingTotals(20, false).map(won)],
        ['양도세 · 10년 거주', ...transferTotals({ residenceYears: 10, livingNow: true }).map(won)],
        ['양도세 · 비거주', ...transferTotals({ residenceYears: 0 }).map(won)],
      ],
    ) +
    note('보유세는 공시가격 20억 원, 양도세는 10억 원에 사서 10년 보유한 집을 20억 원에 팔 때입니다. 단독명의, 60세 미만으로 보고 보유세 세액공제는 넣지 않았습니다.') +
    h2('살 때 — 취득세') +
    p(`집값과 주택 수로 정해집니다. 1주택은 1~3%, 다주택은 조건에 따라 8%나 12%입니다. 집을 산 날부터 60일 안에 신고하고 냅니다. ${link('/acquisition/', '취득세 계산하기')}`) +
    h2('갖고 있을 때 — 재산세와 종부세') +
    p(`매년 6월 1일에 집을 가진 사람이 냅니다. 재산세는 7월과 9월, 종부세는 12월입니다. 시세가 아니라 공시가격으로 계산합니다. ${link('/holding/', '보유세 계산하기')} · ${link('/guide/non-resident-one-house/', '살지 않는 1주택이라면')}`) +
    h2('팔 때 — 양도소득세') +
    p(`판 가격이 아니라 남긴 이익에 냅니다. 1주택은 조건을 채우면 판 가격 12억 원까지 세금이 없습니다. 집을 판 달의 말일부터 2개월 안에 신고합니다. ${link('/transfer/', '양도세 계산하기')} · ${link('/guide/when-to-sell-one-house/', '언제 파는 게 유리할까')}`) +
    h2('계산 기준') +
    p(`2026년은 현행법, 2027년부터는 국회를 통과한 세제개편을 적용합니다. 집값과 공시가격은 그대로라고 봅니다. 반영하지 않은 항목은 ${link('/about/', '사이트 소개')}에 적어 두었습니다.`)
  );
}

function acquisitionHtml(): string {
  const rows = [5, 7.5, 9, 12, 15].map((eok) => {
    const r = calcAcquisition({ price: eok * EOK, houseCount: 1, regulated: false, temporaryTwo: false, over85: false, firstHome: false });
    return [`${eok}억`, pct(r.rate), won(r.acqTax), won(r.eduTax), won(r.total)];
  });
  const big = calcAcquisition({ price: 9 * EOK, houseCount: 1, regulated: false, temporaryTwo: false, over85: true, firstHome: false });
  return (
    `<h2 class="text-lg font-bold">집값별 1주택 취득세</h2><p class="mt-1 text-sm text-subtle">집을 처음 사거나, 산 뒤 1주택이 될 때 내는 세금입니다.</p>` +
    table(['매수 가격', '세율', '취득세', '지방교육세', '합계'], rows) +
    note('전용면적 85㎡ 이하, 감면을 받지 않은 예시입니다.') +
    faqHtml([
      { q: '6억 원에서 9억 원 사이는 세율이 왜 제각각인가요?', a: '이 구간은 가격이 오를수록 세율이 1%에서 3%까지 조금씩 올라갑니다. 세율(%)은 가격(억 원) × 2/3 − 3으로 구합니다. 7억 5천만 원이면 2%입니다.' },
      { q: '전용면적 85㎡가 넘으면 얼마나 더 내나요?', a: `농어촌특별세가 붙습니다. 1주택이면 집값의 0.2%라서, 9억 원 아파트는 ${won(big.farmTax)}을 더 내 모두 ${won(big.total)}입니다.` },
      { q: '2주택이 되면 취득세가 얼마나 오르나요?', a: '새로 사는 집이 조정대상지역에 있으면 8%, 아니면 1주택과 같은 1~3%입니다. 이사하려고 잠시 2주택이 되는 경우는 기한 안에 예전 집을 팔면 1~3%로 냅니다.' },
      { q: '3주택부터는 어떻게 되나요?', a: '세 번째 집은 조정대상지역이면 12%, 아니면 8%입니다. 네 번째 집부터는 지역과 상관없이 12%입니다.' },
      { q: '생애최초 감면은 얼마인가요?', a: `${won(FIRST_HOME_PRICE_LIMIT)} 이하 집을 처음 사면 취득세를 ${won(FIRST_HOME_REDUCTION_LIMIT)}까지 줄여 주는 것으로 계산합니다. 3개월 안에 전입하고 3년 동안 살아야 하며, 지키지 않으면 줄여 준 세금을 다시 냅니다.` },
    ])
  );
}

// ───────────────────────── 세율 안내(계산기와 같은 값) ─────────────────────────

function rulesHtml(): string {
  const rs = RULE_SETS[0];
  const s = rs.settings;
  const term = (min: number, max: number | null) => (max === null ? `${min / 12}년 이상` : min === 0 ? `${max / 12}년 미만` : `${min / 12}년 이상 ${max / 12}년 미만`);
  const short = (group: 'HOUSING' | 'PRESALE_RIGHT', name: string) =>
    rs.short_term_rates.filter(([g]) => g === group).map(([, min, max, rate]) => [`${name} · ${term(min, max)}`, pct(Number(rate))]);
  const surcharge = (n: 2 | 3) => TABLE_YEARS.map((y) => `+${Math.round(surchargeAddFor(y, n, 2) * 100)}%p`);
  const one = TABLE_YEARS.map((y) => ltcgRule(TRANSFER_DEFAULTS, y, 15, 15, true));
  const etc = TABLE_YEARS.map((y) => ltcgRule(TRANSFER_DEFAULTS, y, 15, 15, false));
  const per = (x: { perYear: number; max: number } | null) => (x ? `${x.perYear}% (최대 ${x.max}%)` : '없음');
  const cap = TABLE_YEARS.map((y) => (y < REFORM.LTCG_FROM ? '없음' : won(REFORM.LTCG_CAP[Math.min(y, 2029)])));
  const basic = REFORM.LONG_RESIDENCE_BASIC;
  return (
    `<h2 class="text-lg font-bold">기본세율</h2>` +
    p('남긴 이익에서 공제를 뺀 금액(과세표준)에 세율을 곱하고 누진공제를 뺍니다. 그 세금의 10%만큼 지방소득세가 더 붙습니다.') +
    table(['과세표준', '세율', '누진공제'], rs.brackets.map(([lo, hi, rate, d]) => [hi === null ? `${won(lo)} 초과` : `${won(hi)} 이하`, pct(Number(rate)), won(d)])) +
    h2('2년 안에 팔거나 분양권을 팔 때') +
    p('기본세율 대신 아래의 높은 세율을 냅니다.') +
    table(['무엇을 · 보유 기간', '세율'], [...short('HOUSING', '주택'), ...short('PRESALE_RIGHT', '분양권')]) +
    h2('조정대상지역 다주택 중과') +
    p('기본세율에 아래 비율을 더합니다. 장기보유특별공제도 받지 못합니다.') +
    table(['주택 수', ...YEARS], [['2주택', ...surcharge(2)], ['3주택 이상', ...surcharge(3)]]) +
    note('2026년은 5월 10일 이후 팔고 2027년에 신고하는, 2년 이상 보유한 집 기준입니다. 5월 9일까지 판 집은 중과하지 않습니다.') +
    h2('장기보유특별공제 — 1주택') +
    p('2년 이상 산 1주택이 12억 원을 넘게 팔릴 때 쓰는 표입니다. 숫자는 1년마다 늘어나는 공제율입니다. 보유 공제는 3년, 거주 공제는 2년을 채워야 시작됩니다.') +
    table(['구분', ...YEARS], [['보유 1년당', ...one.map((r) => per(r.hold))], ['거주 1년당', ...one.map((r) => per(r.res))], ['공제 한도', ...cap]]) +
    h2('장기보유특별공제 — 그 밖의 주택') +
    p('비거주 1주택과 조정대상지역이 아닌 다주택에 씁니다. 2028년은 보유와 거주 중 큰 쪽 하나만 받습니다.') +
    table(['구분', ...YEARS], [['보유 1년당', ...etc.map((r) => per(r.hold))], ['거주 1년당', ...etc.map((r) => per(r.res))], ['공제 한도', ...cap]]) +
    h2('1주택 비과세와 기본공제') +
    ul([
      `${s.ONE_HOUSE_MIN_HOLDING_YEARS}년 이상 보유한 1주택은 판 가격 ${won(s.HIGH_PRICE_THRESHOLD)}까지 세금이 없습니다. 넘으면 넘는 비율만큼만 냅니다.`,
      `2017년 8월 3일 이후 조정대상지역에서 산 집은 ${s.ONE_HOUSE_MIN_RESIDENCE_YEARS}년 이상 살아야 합니다.`,
      `기본공제는 한 사람당 1년에 ${won(s.BASIC_DEDUCTION)}입니다.`,
      `${basic.from}년부터 ${basic.minResidence}년 이상 산 1주택을 ${won(basic.maxPrice)} 이하에 팔면 기본공제가 ${won(basic.amount)}으로 늘어납니다.`,
    ]) +
    p(`근거: ${link('https://www.law.go.kr/법령/소득세법', '소득세법(국가법령정보센터)')}. 내 경우의 세금은 ${link('/transfer/', '양도세 계산기')}에서 확인하세요.`)
  );
}

// ───────────────────────── 설명글: 비거주 1주택 종부세 ─────────────────────────
// 근거: 종합부동산세법(법률 제22153호, 2026.12.22 공포, 2027.1.1 시행) 제7조~제10조의2 원문

function nonResidentHtml(): string {
  const calc = (eok: number, residing: boolean, more: Partial<HoldingInput> = {}) =>
    calcHoldingYears({ houseCount: 1, totalPrice: Math.round(eok * EOK), residing, residingPrice: 0, adjusted: false, age: 50, holdingYears: 0, residenceYears: 0, ...more });
  const comp = (eok: number, residing: boolean, i: number) => won(calc(eok, residing)[i].comprehensiveTax);
  const ex = calc(20, false)[1];
  const c = ex.comp;
  const old = calc(20, false, { age: 70, holdingYears: 15 });
  return (
    `<h2 class="text-lg font-bold">먼저 결론</h2>` +
    ul([
      '공시가격 14억 원 이하면 살지 않아도 종부세가 없습니다. 2026년에는 12억 원이 기준이었습니다.',
      '14억 원을 넘으면 사는 사람은 14억 원, 살지 않는 사람은 12억 원을 빼고 계산합니다.',
      '직장이나 질병 때문에 못 사는 경우는 사는 것으로 인정받을 수 있습니다.',
    ]) +
    h2('공시가격별 종부세') +
    table(
      ['공시가격', '2026년', '2027년 거주', '2027년 비거주'],
      [13, 14, 14.1, 15, 20, 30].map((e) => [`${e}억`, comp(e, false, 0), comp(e, true, 1), comp(e, false, 1)]),
    ) +
    note('단독명의, 60세 미만, 보유 5년 미만으로 본 예시입니다. 농어촌특별세를 포함하고 재산세는 뺐습니다. 2026년은 거주 여부와 상관없이 같습니다.') +
    p(`14억 원 바로 위를 눈여겨보세요. 14억 원이면 0원이지만, 1천만 원만 넘어도 비거주자는 12억 원을 뺀 나머지에 세금이 붙어 ${comp(14.1, false, 1)}이 됩니다. 거주자는 같은 가격에 ${comp(14.1, true, 1)}입니다. 공시가격이 14억 원 근처라면 봄에 나오는 공시가격(안)을 꼭 확인하고, 이상하면 의견을 내세요.`) +
    h2('공시가격 20억 원으로 따라 계산하기') +
    p('살지 않는 1주택, 2027년 기준입니다.') +
    table(
      ['순서', '금액'],
      [
        [`① 과세표준 = (20억 − 12억) × ${pct(c.fairRatio)}`, won(c.base)],
        [`② 구간별 세율(${pct(c.rateLow)}~${pct(c.rateTop)})을 곱한 금액`, won(c.gross)],
        ['③ 재산세와 겹치는 부분 빼기', `− ${won(c.propertyCredit)}`],
        ['④ 종부세', won(c.tax)],
        ['⑤ 농어촌특별세 = 종부세 × 20%', won(c.farm)],
        ['합계', won(ex.comprehensiveTax)],
      ],
    ) +
    note(`${pct(c.fairRatio)}는 공정시장가액비율입니다. 법은 70~100% 사이에서 시행령으로 정하게 했고, 여기서는 정부가 예고한 값을 썼습니다. 시행령이 다르게 정해지면 금액도 바뀝니다.`) +
    h2('살지 않아도 거주로 인정받는 경우') +
    p('아래에 해당하면 살고 있는 것으로 보아 14억 원을 뺍니다.') +
    ul([
      '그 집에서 1년 이상 이어서 산 적이 있고, 취학·질병 치료·근무 같은 부득이한 사정으로 지금 살지 못하는 경우',
      '그 밖에 시행령으로 정하는 사정이 있는 경우',
      '인정은 모두 합해 4번까지입니다. 종부세는 1년에 한 번 매기므로 4년 치입니다.',
      '저절로 적용되지 않습니다. 그해 9월 16일부터 30일 사이에 세무서에 신청해야 합니다.',
    ]) +
    p('어떤 서류가 필요한지, 무엇을 거주로 보는지는 시행령에서 정합니다. 신청하기 전에 세무서에 확인하세요.') +
    h2('오래 갖고 있던 분은 2028년이 더 큰 변화입니다') +
    p('1주택자는 나이와 기간에 따라 종부세를 깎아 줍니다. 그런데 기간을 세는 기준이 보유에서 거주로 바뀝니다. 살지 않았다면 오래 갖고 있어도 2028년부터는 기간 공제를 받지 못합니다.') +
    table(
      ['구분', ...YEARS],
      [
        ['15년 보유 · 거주 0년 공제율', '50%', '25%', '없음', '없음'],
        ['공제 금액 한도', '없음', '800만 원', '600만 원', '600만 원'],
        ['예시: 70세, 공시가격 20억', ...old.map((r) => won(r.comprehensiveTax))],
      ],
    ) +
    note('예시는 2026년에 70세, 15년 보유, 거주 기간이 없는 단독명의 1주택입니다. 나이 공제(60세 20%, 65세 30%, 70세 40%)는 살지 않아도 그대로 받습니다.') +
    h2('부부 공동명의라면') +
    p('부부가 1주택을 나눠 가졌다면 각자 자기 지분의 공시가격이 9억 원을 넘을 때만 종부세를 냅니다. 반씩 가졌다면 집 전체로 18억 원까지는 살지 않아도 종부세가 없습니다. 넘으면 한 사람당 거주 9억 원, 비거주 6억 원을 뺍니다. 한 사람이 가진 1주택처럼 계산하는 방법도 있습니다. 나이와 기간 공제는 한 사람 방식에서만 받으므로, 나이가 많거나 오래 살았다면 두 방법을 비교해 보세요.') +
    h2('확인할 것') +
    ul([
      '기준일은 매년 6월 1일입니다. 그날의 상태로 그해 종부세가 정해집니다.',
      '재산세와 종부세를 더한 금액은 지난해의 1.5배를 넘지 않습니다.',
      '이사하면서 잠시 2주택이 됐거나 집을 상속받은 경우도 1주택으로 인정받을 수 있습니다. 이것도 9월에 신청합니다.',
    ]) +
    p(`내 공시가격으로 계산하려면 ${link('/holding/', '보유세 계산기')}에서 1채를 고르고 거주 여부를 바꿔 보세요. 팔 때 세금은 ${link('/transfer/', '양도세 계산기')}에 있습니다.`) +
    note(`근거: ${link('https://www.law.go.kr/법령/종합부동산세법', '종합부동산세법')} 제7조부터 제10조의2(2026년 12월 22일 공포, 2027년 1월 1일 시행). 2026년 12월 30일에 확인했습니다.`)
  );
}

// ───────────────────────── 설명글: 1주택 언제 팔까 ─────────────────────────
// 근거: 소득세법(법률 제22151호, 2026.12.22 공포) 제95조·제103조·부칙 제11조·제13조, 같은 법 시행령 제155조제1항 원문

function whenToSellHtml(): string {
  const row = (label: string, v: Partial<TransferInput>) => [label, ...transferTotals(v).map(won)];
  const rich: Partial<TransferInput> = { transferPrice: 60 * EOK, acquisitionPrice: 20 * EOK, holdingYears: 15, residenceYears: 15, livingNow: true };
  return (
    `<h2 class="text-lg font-bold">먼저 결론</h2>` +
    ul([
      '10년 넘게 산 집은 서두를 이유가 적습니다. 2027년부터 기본공제가 늘어 세금이 오히려 줄어듭니다. 단, 차익이 아주 크면 다릅니다.',
      '오래 갖고만 있고 거의 살지 않은 집은 2027년까지 파는 쪽이 유리합니다. 2028년부터 공제가 크게 줄어듭니다.',
      '지금 살고 있고 거주 기간이 짧다면, 더 살수록 공제가 빨리 늘어납니다.',
    ]) +
    h2('거주 기간별로 비교하면') +
    table(
      ['10년 보유한 집', ...YEARS],
      [
        row('10년 거주 · 계속 거주', { residenceYears: 10, livingNow: true }),
        row('5년 거주 · 계속 거주', { residenceYears: 5, livingNow: true }),
        row('5년 거주 · 이사 나옴', { residenceYears: 5 }),
        row('2년 거주 · 이사 나옴', { residenceYears: 2 }),
        row('거주한 적 없음', { residenceYears: 0 }),
      ],
    ) +
    note('10억 원에 산 1주택을 20억 원에 팔 때입니다. 2026년에 보유 10년, 단독명의, 살 때 비조정지역, 필요경비 0원으로 보았고 지방소득세를 포함합니다. 집값은 그대로라고 보았습니다.') +
    p('같은 5년 거주라도 계속 사는 사람과 이사 나온 사람의 차이가 해마다 벌어집니다. 2028년부터는 거주한 해만 공제가 크게 늘기 때문입니다.') +
    h2('공제율이 이렇게 바뀝니다') +
    p('장기보유특별공제는 오래 가진 집의 이익을 깎아 주는 제도입니다. 2028년부터 이름이 장기거주 소득공제로 바뀌고, 기준도 보유에서 거주로 옮겨 갑니다.') +
    table(
      ['파는 때', '2년 이상 산 1주택', '그 밖의 주택'],
      [
        ['2027년까지', '보유 1년 4% + 거주 1년 4%', '보유 1년 2%'],
        ['2028년', '보유 1년 2% + 거주 1년 6%', '보유 1년 1%, 거주 1년 2% 중 큰 쪽'],
        ['2029년부터', '거주 1년 8%', '거주 1년 2%'],
      ],
    ) +
    note('1주택은 최대 80%, 그 밖의 주택은 최대 30%입니다. 2028년에 보유로만 받으면 최대 15%입니다. 모두 3년 이상 보유해야 받습니다.') +
    p('10년을 살고 10년을 보유했다면 세 시기 모두 80%로 같습니다. 공제율은 거주 기간이 10년보다 짧을 때만 줄어듭니다.') +
    h2('차익이 큰 집은 한도를 보세요') +
    p('2028년부터는 공제 금액에도 한도가 생깁니다. 2028년에는 20억 원, 2029년부터는 10억 원입니다. 공동명의라면 지분만큼 나눕니다. 그래서 15년을 산 집이라도 차익이 크면 세금이 늘어납니다.') +
    table(['20억에 사서 60억에 팔 때', ...YEARS], [row('15년 보유 · 15년 거주', rich)]) +
    note('단독명의 1주택, 필요경비 0원으로 본 예시입니다.') +
    h2('10년 산 집의 기본공제 2,500만 원') +
    p('2027년부터 1주택에 10년 이상 살고 30억 원 이하로 팔면 기본공제가 250만 원에서 2,500만 원으로 늘어납니다. 가족 같은 특수관계인에게 팔면 받지 못합니다. 위 표에서 10년 산 집의 세금이 2027년에 줄어든 이유입니다.') +
    h2('파는 날을 정하기 전에') +
    ul([
      '파는 날은 계약일이 아니라 잔금을 받은 날입니다. 등기를 먼저 넘기면 등기 접수일입니다. 해를 넘기면 규칙이 달라집니다.',
      '직장·학교·치료 때문에 집을 비웠다면, 1년 이상 이어서 살던 집에 한해 비운 기간을 4년까지 거주로 쳐 줍니다. 2028년 이후 팔 때부터입니다.',
      '이사하려고 잠시 2주택이 됐다면 새 집을 산 날부터 3년 안에 예전 집을 팔아야 합니다. 두 집이 모두 조정대상지역이고 새 집을 2026년 8월 4일 이후 계약했다면 2년입니다.',
      '집값이 오르내리는 폭이 세금 차이보다 클 수 있습니다. 세금만 보고 정하지 마세요.',
    ]) +
    p(`내 가격과 기간으로 보려면 ${link('/transfer/', '양도세 계산기')}에 넣어 보세요. 팔지 않고 갖고 있을 때 드는 세금은 ${link('/holding/', '보유세 계산기')}에서 볼 수 있습니다.`) +
    note(`근거: ${link('https://www.law.go.kr/법령/소득세법', '소득세법')} 제95조와 제103조(2026년 12월 22일 공포), 같은 법 시행령 제155조. 2026년 12월 30일에 확인했습니다.`)
  );
}

// ───────────────────────── 설명글: 공시가격 15억 보유세 ─────────────────────────
// 근거: 지방세법 시행령 제109조, 종합부동산세법(법률 제22153호) 제7조~제9조 원문

/** 공시가격 9억 초과 주택의 재산세 합계(도시지역분·지방교육세 포함). ratio = 공정시장가액비율 */
export function propertyTaxOver9(price: number, ratio: number) {
  const base = price * ratio;
  const main = 570_000 + (base - 3 * EOK) * 0.004;
  return { base, main, urban: base * 0.0014, edu: main * 0.2, total: main * 1.2 + base * 0.0014 };
}

function holding15Html(): string {
  const calc = (eok: number, residing: boolean, more: Partial<HoldingInput> = {}) =>
    calcHoldingYears({ houseCount: 1, totalPrice: eok * EOK, residing, residingPrice: 0, adjusted: false, age: 50, holdingYears: 0, residenceYears: 0, ...more });
  const live = calc(15, true);
  const away = calc(15, false);
  const t = propertyTaxOver9(15 * EOK, 0.45);
  const full = propertyTaxOver9(15 * EOK, 0.6);
  return (
    `<h2 class="text-lg font-bold">먼저 결론</h2>` +
    ul([
      `2026년에는 1년에 ${won(live[0].total)}입니다. 재산세가 ${won(live[0].propertyTax)}, 종부세가 ${won(live[0].comprehensiveTax)}입니다.`,
      `2027년부터 그 집에 살면 ${won(live[1].total)}으로 줄고, 살지 않으면 ${won(away[1].total)}으로 늘어납니다.`,
      '부부가 반씩 가진 공동명의라면 종부세는 없고 재산세만 냅니다.',
    ]) +
    table(
      ['공시가격 15억', ...YEARS],
      [
        ['재산세(모두 같음)', ...live.map((r) => won(r.propertyTax))],
        ['종부세 · 거주', ...live.map((r) => won(r.comprehensiveTax))],
        ['종부세 · 비거주', ...away.map((r) => won(r.comprehensiveTax))],
      ],
    ) +
    note('1세대 1주택 단독명의, 60세 미만, 보유 5년 미만으로 본 예시입니다. 공시가격은 그대로라고 보았습니다. 종부세에는 농어촌특별세가 들어 있습니다.') +
    h2('재산세 계산해 보기') +
    p('1주택이면 공시가격의 45%에만 세율을 매깁니다. 재산세에는 도시지역분과 지방교육세가 함께 붙습니다.') +
    table(
      ['순서', '금액'],
      [
        ['① 과세표준 = 15억 × 45%', won(t.base)],
        ['② 재산세 = 57만 원 + 3억 초과분 × 0.4%', won(t.main)],
        ['③ 도시지역분 = 과세표준 × 0.14%', won(t.urban)],
        ['④ 지방교육세 = 재산세 × 20%', won(t.edu)],
        ['합계', won(t.total)],
      ],
    ) +
    p(`45%라는 비율은 정부가 해마다 다시 정합니다. 지금 시행령에는 2026년 몫만 적혀 있어서, 이 글은 2027년 이후에도 같다고 보고 계산했습니다. 이어지지 않으면 60%가 적용되어 재산세가 ${won(full.total)}으로 늘어납니다.`) +
    h2('종부세 계산해 보기') +
    p(`살고 있다면 2027년부터 14억 원을 빼므로 1억 원만 남습니다. 여기에 ${pct(live[1].comp.fairRatio)}를 곱한 ${won(live[1].comp.base)}에 세율 0.5%를 매기고, 재산세와 겹치는 부분을 뺍니다. 농어촌특별세까지 더해 ${won(live[1].comprehensiveTax)}입니다.`) +
    p(`살지 않는다면 12억 원만 빼므로 3억 원이 남습니다. 같은 방법으로 계산하면 ${won(away[1].comprehensiveTax)}입니다. 직장이나 치료 때문에 집을 비운 경우는 거주로 인정받을 수 있습니다. 조건은 ${link('/guide/non-resident-one-house/', '비거주 1주택 종부세')}에 정리했습니다.`) +
    note(`${pct(live[1].comp.fairRatio)}는 정부가 예고한 비율입니다. 시행령으로 확정되면 달라질 수 있습니다.`) +
    h2('부부 공동명의면 종부세가 없는 이유') +
    p('종부세는 집이 아니라 사람마다 매깁니다. 15억 원 집을 반씩 가지면 한 사람 몫은 7억 5천만 원입니다. 공동명의는 한 사람 몫이 9억 원을 넘어야 종부세를 내므로 두 사람 모두 내지 않습니다. 살지 않아도 마찬가지입니다. 재산세는 합하면 단독명의와 같습니다.') +
    p('다만 이미 가진 집의 명의를 나누면 증여로 봅니다. 증여세와 취득세가 아끼는 종부세보다 클 수 있으니 먼저 따져 보세요.') +
    h2('나이가 많으면 종부세가 줄어듭니다') +
    p(`단독명의 1주택자는 60세부터 20%, 65세부터 30%, 70세부터 40%를 깎아 줍니다. 5년 이상 살았다면 더 깎아 주어 합쳐서 80%까지 됩니다. 예를 들어 2026년에 70세이고 15년을 보유하며 산 사람은 2027년 종부세가 ${won(calc(15, true, { age: 70, holdingYears: 15, residenceYears: 15 })[1].comprehensiveTax)}입니다.`) +
    h2('공시가격이 조금 다르다면') +
    table(
      ['공시가격', '2026년', '2027년 거주', '2027년 비거주'],
      [12, 14, 15, 16, 18].map((e) => [`${e}억`, won(calc(e, true)[0].total), won(calc(e, true)[1].total), won(calc(e, false)[1].total)]),
    ) +
    note('재산세와 종부세를 더한 1년 보유세입니다.') +
    h2('언제 내나요') +
    ul([
      '6월 1일에 집을 가진 사람이 그해 세금을 모두 냅니다. 6월 1일까지 잔금을 치르면 산 사람이 냅니다.',
      '재산세는 7월과 9월에 반씩, 종부세는 12월에 냅니다.',
    ]) +
    p(`내 집 공시가격은 ${link('https://www.realtyprice.kr/', '공시가격 알리미')}에서 찾아 ${link('/holding/', '보유세 계산기')}에 넣어 보세요.`) +
    note(`근거: ${link('https://www.law.go.kr/법령/지방세법시행령', '지방세법 시행령')} 제109조, ${link('https://www.law.go.kr/법령/종합부동산세법', '종합부동산세법')} 제7조부터 제9조. 2026년 12월 30일에 확인했습니다.`)
  );
}

// ───────────────────────── 소개·개인정보처리방침 ─────────────────────────

function aboutHtml(): string {
  return (
    `<h2 class="text-lg font-bold">무엇을 하는 곳인가요</h2>` +
    p('아파트를 살 때, 갖고 있을 때, 팔 때 내는 세금을 계산하는 무료 사이트입니다. 세제개편으로 해마다 규칙이 달라져서, 2026년부터 2029년까지를 한 표에 나란히 보여 드립니다. 결과 금액만이 아니라 계산식도 함께 보여 드립니다.') +
    h2('어떤 법을 기준으로 하나요') +
    ul([
      '양도세는 소득세법, 종부세는 종합부동산세법, 재산세와 취득세는 지방세법을 따릅니다.',
      '2027년부터는 2026년 12월 국회를 통과한 세제개편을 적용합니다.',
      '종부세 공정시장가액비율은 시행령으로 정해져서, 정부가 예고한 값을 씁니다. 확정되면 달라질 수 있습니다.',
      '예시 표의 금액도 계산기와 같은 식으로 계산합니다.',
    ]) +
    h2('반영하지 않는 것') +
    ul([
      '취득세: 법인, 증여, 상속으로 얻은 집과 공시가격이 낮은 집의 중과 제외',
      '보유세: 지역자원시설세, 부부 공동명의 특례, 임대주택 합산배제',
      '재산세의 1주택 할인 비율(공시가격의 43~45%만 계산)은 해마다 다시 정합니다. 2027년 이후에도 2026년과 같다고 봅니다.',
      '보유세에서 여러 채를 입력하면 공시가격을 똑같이 나눠 재산세를 계산합니다.',
      '앞으로의 집값과 공시가격 변화',
    ]) +
    h2('이용할 때 알아 두세요') +
    p(`계산 결과는 참고용이며 세무 상담이나 신고를 대신하지 않습니다. 신고하기 전에 ${link('https://www.hometax.go.kr/', '홈택스')}나 세무 전문가에게 확인하세요. 공시가격은 ${link('https://www.realtyprice.kr/', '공시가격 알리미')}에서 조회할 수 있습니다.`) +
    h2('문의') +
    p(`계산이 틀렸거나 궁금한 점이 있으면 ${link('mailto:zzhatpt@gmail.com', 'zzhatpt@gmail.com')}으로 알려 주세요.`)
  );
}

function privacyHtml(): string {
  return (
    `<h2 class="text-lg font-bold">입력한 금액은 서버로 보내지 않습니다</h2>` +
    p('회원가입이 없고 이름이나 연락처를 받지 않습니다. 집값, 나이, 보유 기간 같은 입력값은 이용자의 브라우저 안에서만 계산합니다. 새로고침해도 남아 있도록 브라우저에 잠시 저장하며, 탭을 닫으면 지워집니다. 화면 밝기 설정은 브라우저에 계속 저장됩니다. 예전에 계산 이력을 저장했다면 그 기록도 브라우저에 남아 있을 수 있습니다. 브라우저의 사이트 데이터를 지우면 모두 삭제됩니다.') +
    h2('자동으로 수집되는 정보') +
    ul([
      '서버 접속 기록: IP 주소, 접속 시각, 본 페이지, 브라우저 종류가 남을 수 있습니다. 오류 확인과 보안에 씁니다.',
      'Google 애널리틱스: 방문한 페이지, 기기와 브라우저 종류, 대략적인 지역을 쿠키로 모읍니다. 이용 통계를 보는 데 씁니다.',
      '글꼴을 불러올 때 jsDelivr 서버에 IP 주소가 전달됩니다.',
    ]) +
    h2('광고와 쿠키') +
    p('이 사이트는 Google 애드센스를 사용합니다. Google을 비롯한 광고 사업자는 쿠키를 써서 이용자가 이 사이트나 다른 사이트를 방문한 기록을 바탕으로 광고를 보여 줄 수 있습니다.') +
    ul([
      `맞춤 광고는 ${link('https://myadcenter.google.com/', 'Google 광고 설정')}에서 끌 수 있습니다.`,
      `Google이 정보를 쓰는 방법은 ${link('https://policies.google.com/technologies/partner-sites?hl=ko', 'Google 안내')}에서 볼 수 있습니다.`,
      `애널리틱스 수집은 ${link('https://tools.google.com/dlpage/gaoptout?hl=ko', '차단 프로그램')}으로 막을 수 있습니다.`,
      '브라우저 설정에서 쿠키를 막아도 계산기는 그대로 쓸 수 있습니다.',
    ]) +
    h2('문의') +
    p(`개인정보에 관한 문의는 ${link('mailto:zzhatpt@gmail.com', 'zzhatpt@gmail.com')}으로 보내 주세요. 메일로 받은 주소와 내용은 답변하는 데만 씁니다.`) +
    h2('바뀌는 내용') +
    p('내용이 바뀌면 이 페이지에 알립니다. 시행일: 2026년 12월 30일')
  );
}

const GUIDES: Record<string, () => string> = {
  '/': homeHtml,
  '/acquisition': acquisitionHtml,
  '/holding': () => render(holdingGuide()),
  '/transfer': () => render(transferGuide()),
  '/rules': rulesHtml,
  '/guide/non-resident-one-house': nonResidentHtml,
  '/guide/when-to-sell-one-house': whenToSellHtml,
  '/guide/holding-tax-15eok': holding15Html,
  '/about': aboutHtml,
  '/privacy': privacyHtml,
};

const cache = new Map<string, string>();

/** 그 페이지의 설명 HTML. 설명이 없는 페이지는 빈 문자열 */
export function guideHtml(path: string): string {
  const make = GUIDES[path];
  if (!make) return '';
  let html = cache.get(path);
  if (html === undefined) cache.set(path, (html = make()));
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
    `<nav aria-label="다른 페이지" class="mt-8 text-sm"><ul>${links}</ul></nav></main>`
  );
}
