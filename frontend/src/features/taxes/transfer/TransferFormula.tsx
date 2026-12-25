import type { ReactNode } from 'react';

import { RULE_SETS } from '../../../api/mock/data';
import { exactWon as w, FormulaLine, FormulaTable, shortWon, StepHead, Term, TermBox, type FormulaGroup, type FormulaRow, type Link } from '../FormulaTable';
import { pct } from '../types';
import { EXPENSE_HELP } from './expenseHelp';
import type { LtcgPart, TransferResult } from './engine';

type Group = 1 | 2 | 3;
type Row = FormulaRow<TransferResult> & { group: Group };

const HIGH = RULE_SETS[0].settings.HIGH_PRICE_THRESHOLD;

const p = (rate: number) => pct(Math.round(rate * 10000) / 10000);

/** 전액 비과세·양도차손이면 ② 이후는 계산하지 않음 */
const noTax = (r: TransferResult) => r.gain <= 0 || r.exemption === 'ONE_HOUSE_FULL';
const dash = <span className="text-subtle">—</span>;

/** 공제율 한 부분 설명: "보유 10년 × 4% = 40%" */
function partLine(name: string, x: LtcgPart | null, none: string): string {
  if (!x) return `${name} 공제 ${none}`;
  if (x.years < x.minYears) return `${name} ${x.years}년 → 0% (${x.minYears}년 이상부터)`;
  const capped = x.years * x.perYear > x.max;
  return `${name} ${x.years}년 × ${x.perYear}% = ${x.percent}%${capped ? ` (최대 ${x.max}%)` : ''}`;
}

/**
 * 장기보유특별공제율 칸: 큰 숫자 + 보유(파랑)·거주(초록) 막대(최대 80% 기준) + 내 기간으로 계산한 내역.
 * 예) 60% / [■■■■■■■■■■□□] / 보유 10년 × 4% = 40% / + 거주 5년 × 4% = 20%
 */
function LtcgRateCell({ r }: { r: TransferResult }) {
  const b = r.ltcgParts;
  const total = Math.round(r.ltcgRate * 100);
  if (b.excluded)
    return (
      <span className="block">
        <span className="block text-base font-bold text-subtle">0%</span>
        <span className="block text-[11px] font-normal leading-tight text-subtle">{b.excluded}</span>
      </span>
    );
  const hp = b.hold?.percent ?? 0;
  const rp = b.res?.percent ?? 0;
  const max = b.combine === 'max';
  // 큰 쪽만 적용될 때는 적용되는 쪽만 막대에 그림
  const holdBar = max ? (hp >= rp ? hp : 0) : hp;
  const resBar = max ? (hp >= rp ? 0 : rp) : Math.min(rp, 80 - hp);
  const none = r.year >= 2029 ? '없음(2029~)' : '없음';
  return (
    <span className="block">
      <span className="block text-lg font-extrabold text-primary">{total}%</span>
      <span className="my-1 flex h-2 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`최대 80% 중 보유 ${holdBar}%, 거주 ${resBar}%`}>
        <span className="h-full bg-primary" style={{ width: `${(holdBar / 80) * 100}%` }} />
        <span className="h-full bg-deduct" style={{ width: `${(resBar / 80) * 100}%` }} />
      </span>
      <span className="block text-[11px] font-normal leading-snug text-subtle">
        <span className="block">
          <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-primary" aria-hidden />
          {partLine('보유', b.hold, none)}
        </span>
        <span className="block">
          <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-deduct" aria-hidden />
          {max ? '' : '+ '}
          {partLine('거주', b.res, b.rule.startsWith('일반') ? '없음(일반 표)' : none)}
        </span>
        <span className="block font-medium">{max ? '둘 중 큰 쪽 적용' : b.hold && b.res && hp + rp > 80 ? '합계 최대 80%' : ''}</span>
      </span>
    </span>
  );
}

/** 과세 비율: 전액 비과세 0 / 고가주택 (양도가−12억)÷양도가 / 그 외 1 */
const taxRatio = (r: TransferResult) => (r.exemption === 'ONE_HOUSE_FULL' ? 0 : r.exemption === 'ONE_HOUSE_HIGH_PRICE' ? r.highPriceRatio : 1);

/** 세율 구간: "1,400만~5,000만" / "1,400만 이하" / "10억 초과" */
const bracketText = ([lo, hi]: [number, number | null]) => (hi === null ? `${shortWon(lo)} 초과` : lo <= 0 ? `${shortWon(hi)} 이하` : `${shortWon(lo)}~${shortWon(hi)}`);

/**
 * 각 칸은 "결과 금액" + 그 아래 작은 글씨로 "실제 숫자로 쓴 식"(예: 8억 8,000만 × 20%).
 * 6억에 사서 15억에 판 예제를 손으로 풀던 순서 그대로입니다.
 */
const ROWS: Row[] = [
  { op: '', id: 'transferPrice', group: 1, label: '양도가액', core: true, help: '집을 판 실제 가격(실거래가)이에요. 계약서에 적힌 매매대금이에요.', value: (r) => w(r.input.transferPrice) },
  { op: '−', id: 'acqPrice', group: 1, label: '취득가액', core: true, help: '집을 살 때 실제로 낸 가격이에요. 분양받았다면 분양가예요.', value: (r) => w(r.input.acquisitionPrice) },
  { op: '−', id: 'expenses', group: 1, label: '필요경비', help: EXPENSE_HELP, value: (r) => w(r.input.expenses), hideIfZero: (r) => r.input.expenses },
  { op: '=', id: 'gain', group: 1, label: '양도차익', strong: true, help: '집을 팔아서 실제로 남긴 돈이에요. 0 이하면 양도세가 없어요.', value: (r) => (r.gain <= 0 ? '0' : w(r.gain)), sub: (r) => (r.gain <= 0 ? '손해 — 세금 없음' : '') },

  {
    op: '×', id: 'highRatio', group: 2, label: '과세 비율(비과세)',
    help: <>양도차익 중 몇 %에 세금을 매길지예요.<span className="mt-1 block">1주택 비과세 · 12억 이하: 0% (세금 없음)</span><span className="mt-1 block">1주택 비과세 · 12억 초과: (양도가액 − 12억) ÷ 양도가액</span><span className="mt-1 block">비과세 아님(다주택, 보유 2년 미만 등): 100%</span></>,
    value: (r) => (r.gain <= 0 ? dash : <span className="font-semibold">{p(taxRatio(r))}</span>),
    sub: (r) =>
      r.gain <= 0
        ? ''
        : r.exemption === 'ONE_HOUSE_FULL'
          ? `${r.exemptionNote} → 전액 비과세`
          : r.exemption === 'ONE_HOUSE_HIGH_PRICE'
            ? `(${w(r.input.transferPrice)} − ${w(HIGH)}) ÷ ${w(r.input.transferPrice)}`
            : `비과세 아님${r.exemptionNote ? `(${r.exemptionNote})` : ''}`,
    key: (r) => (r.gain <= 0 ? -1 : taxRatio(r)),
  },
  {
    op: '=', id: 'taxable', group: 2, label: '과세 대상 차익',
    help: '양도차익 중 실제로 세금을 매기는 부분이에요. 양도차익 × 과세 비율.',
    value: (r) => (noTax(r) ? dash : w(r.beforeOwnership)),
    sub: (r) => (noTax(r) ? '' : `${w(r.gain)} × ${p(taxRatio(r))}`),
    key: (r) => (noTax(r) ? -1 : r.beforeOwnership),
    hideIfZero: (r) => (!noTax(r) && taxRatio(r) < 1 ? 1 : 0),
  },
  {
    op: '×', id: 'share', group: 2, label: '내 지분',
    help: '공동명의는 사람마다 따로 세금을 계산해요. 내 지분만큼의 양도차익에 대해서만 내가 세금을 내요(기본공제 250만도 1인당 각각).',
    value: (r) => (noTax(r) ? dash : `${r.input.ownershipRatio}%`), sub: (r) => (noTax(r) ? '' : `= 내 몫 ${w(r.taxableGain)}`),
    hideIfZero: (r) => (r.input.ownershipRatio < 100 ? 1 : 0),
  },
  {
    op: '', id: 'ltcgRate', group: 2, label: '★ 장기보유특별공제율', core: true, emphasis: true,
    help: <>입력한 보유기간·거주기간으로 계산한 공제율이에요. 이 비율만큼 양도차익을 깎아 줘요.<span className="mt-1 block">현행 1주택(2년 이상 거주): 보유 1년 4% + 거주 1년 4%, 각각 최대 40%, 합계 최대 80%</span><span className="mt-1 block">2028년: 보유 1년 2%(최대 20%) + 거주 1년 6%(최대 60%)</span><span className="mt-1 block">2029년~: 거주 1년 8%(최대 80%), 보유 공제 없음</span><span className="mt-1 block">그 외 주택: 현행 보유 1년 2%(최대 30%). 다주택 중과가 적용되면 공제가 없어요.</span><span className="mt-1 block">막대: 파랑 = 보유 공제, 초록 = 거주 공제 (끝까지 차면 80%)</span></>,
    value: (r) => (noTax(r) ? dash : <LtcgRateCell r={r} />),
    sub: (r) => (noTax(r) || r.ltcgParts.excluded ? '' : r.ltcgParts.rule),
    key: (r) => (noTax(r) ? -1 : r.ltcgRate),
  },
  {
    op: '', id: 'ltcgCap', group: 2, label: '★ 공제 한도', emphasis: true,
    help: <>깎아 주는 금액의 상한이에요. 현행은 한도가 없어요.<span className="mt-1 block">2026 세제개편안: 2028년 20억 · 2029년~ 10억 (공동명의는 지분만큼 나눔)</span><span className="mt-1 block">예) 과세 대상 차익 30억 × 80% = 24억 → 2029년엔 10억만 공제</span></>,
    value: (r) => (noTax(r) ? dash : r.ltcgCap === null ? '없음' : <span className="font-bold text-warn">{shortWon(r.ltcgCap)}</span>),
    sub: (r) => (noTax(r) ? '' : r.ltcgCut > 0 ? `한도에 걸려 ${w(r.ltcgCut)} 덜 공제` : r.ltcgCap === null ? '' : '안 걸림'),
    key: (r) => (noTax(r) ? -1 : (r.ltcgCap ?? 0) + r.ltcgCut),
  },
  {
    op: '−', id: 'ltcg', group: 2, label: '★ 장기보유특별공제', core: true, strong: true, emphasis: true,
    help: <>과세 대상 차익 × 공제율이에요. 한도를 넘으면 한도까지만 빼 줘요.</>,
    value: (r) => (noTax(r) ? dash : w(r.ltcg)), sub: (r) => (noTax(r) ? '' : `${w(r.taxableGain)} × ${p(r.ltcgRate)}${r.ltcgCut > 0 ? ' (한도)' : ''}`), key: (r) => (noTax(r) ? -1 : r.ltcg),
  },
  { op: '−', id: 'basic', group: 2, label: '기본공제', help: <>1년에 한 번, 1인당 250만 원을 빼 줘요.<span className="mt-1 block">2026 세제개편안: 아래 조건을 모두 충족하면 2,500만 원</span><span className="block">① 2027년 이후 양도 ② 1세대 1주택 ③ 10년 이상 거주 ④ 양도가 30억 이하</span><span className="mt-1 block">하나라도 안 맞으면 지금처럼 250만 원이에요. 다주택자, 거주 10년 미만, 2026년 양도는 모두 250만 원.</span></>, value: (r) => (noTax(r) ? dash : w(r.basic)), sub: (r) => (noTax(r) ? '' : r.basic > 2_500_000 ? '10년 거주 1주택(개편안)' : '1인당 연 250만'), key: (r) => (noTax(r) ? -1 : r.basic) },
  {
    op: '=', id: 'taxBase', group: 2, label: '과세표준', strong: true,
    help: <>세율을 곱하는 실제 기준 금액이에요.<span className="mt-1 block">과세 대상 차익 − 장기보유특별공제 − 기본공제</span></>,
    value: (r) => (noTax(r) ? '0' : w(r.taxBase)),
    sub: (r) => (noTax(r) ? '' : `${w(r.taxableGain)} − ${w(r.ltcg)} − ${w(r.basic)}`),
    key: (r) => r.taxBase,
  },

  {
    op: '×', id: 'rate', group: 3, label: '세율', core: true,
    help: <>과세표준이 클수록 높은 세율 구간에 걸려요(6~45%).<span className="mt-1 block">1,400만 이하 6% · ~5,000만 15% · ~8,800만 24% · ~1.5억 35% · ~3억 38% · ~5억 40% · ~10억 42% · 10억 초과 45%</span><span className="mt-1 block">2년 미만 보유: 1년 미만 70% · 2년 미만 60%</span><span className="mt-1 block">조정대상지역 다주택 중과(2주택 / 3주택 이상): 2026년 5월 10일 이후 팔고 2027년에 신고하면 +5%p / +10%p</span><span className="mt-1 block">개편안: 2027년 +5 / +10%p · 2028년 +10 / +15%p · 2029년~ +20 / +30%p</span></>,
    value: (r) => (r.rateKind === 'none' ? dash : p(r.rate)),
    sub: (r) => (r.rateKind === 'none' ? '' : r.rateKind === 'short' || !r.bracket ? r.rateNote : `${bracketText(r.bracket)} 구간${r.rateKind === 'surcharge' ? ` · ${r.rateNote}` : ''}`),
    key: (r) => r.rate,
  },
  {
    op: '−', id: 'progDed', group: 3, label: '누진공제',
    help: <>구간별로 나눠 계산하는 대신 한 번에 계산하려고 빼 주는 금액이에요.<span className="mt-1 block">예) 3,270만 → 1,400만×6% + 1,870만×15% = 364만 5천 = 3,270만×15% − 126만</span></>,
    value: (r) => (r.rateKind === 'none' ? dash : w(r.progDeduction)), sub: (r) => (r.rateKind === 'short' ? '단일세율은 없음' : ''), key: (r) => r.progDeduction,
  },
  {
    op: '=', id: 'tax', group: 3, label: '양도소득세', strong: true, help: '국세청에 내는 국세예요. 판 달 말일부터 2개월 안에 신고·납부해요.',
    value: (r) => w(r.tax),
    sub: (r) => (r.rateKind === 'none' ? '' : `${w(r.taxBase)} × ${p(r.rate)}${r.progDeduction ? ` − ${w(r.progDeduction)}` : ''}`),
    key: (r) => r.tax,
  },
  { op: '+', id: 'local', group: 3, label: '지방소득세', help: '양도소득세의 10%를 시·군·구청에 따로 내는 지방세예요.', value: (r) => w(r.local), sub: (r) => (r.tax ? `${w(r.tax)} × 10%` : ''), key: (r) => r.local },
];

const GROUPS: Record<Group, FormulaGroup> = {
  1: { title: '① 양도차익 — 얼마 남았나', tone: 'primary' },
  2: { title: '② 과세표준 — 세금 매길 금액', tone: 'deduct' },
  3: { title: '③ 양도세', tone: 'subtle' },
};

export const TRANSFER_TITLE = '양도소득세는 이렇게 계산해요';

/** 양도세 공식 3줄(항목 칩 ↔ 표의 줄 연결) */
export function transferFormula(link: Link) {
  return (
    <>
      <FormulaLine first>
        <StepHead tone="primary" rows={['gain']} link={link}>① 양도차익</StepHead> = <Term rows={['transferPrice']} link={link}>양도가액</Term>−
        <Term rows={['acqPrice']} link={link}>취득가액</Term>− <Term rows={['expenses']} link={link}>필요경비</Term>
      </FormulaLine>
      <FormulaLine>
        <StepHead tone="deduct" rows={['taxBase']} link={link}>② 과세표준</StepHead> = <Term rows={['gain']} link={link}>양도차익</Term>×
        <Term hi rows={['highRatio', 'taxable']} link={link}>과세 비율</Term>−
        <Term hi rows={['ltcgRate', 'ltcgCap', 'ltcg']} link={link}>★ 장기보유특별공제</Term>− <Term rows={['basic']} link={link}>기본공제</Term>
      </FormulaLine>
      <FormulaLine>
        <StepHead tone="subtle" rows={['tax']} link={link}>③ 양도세</StepHead> =
        <TermBox row="tax" link={link} title="과세표준 × 세율 − 누진공제 = 양도소득세">
          <Term rows={['taxBase']} link={link}>과세표준</Term> × <Term hi rows={['rate']} link={link}>세율</Term>− <Term rows={['progDed']} link={link}>누진공제</Term>
        </TermBox>
        + <Term rows={['local']} link={link}>지방소득세</Term>
      </FormulaLine>
    </>
  );
}

/** 양도세 수식을 한 줄씩 펼쳐 올해(현행) · 2027 · 2028 · 2029(2026 세제개편안)에 팔 때를 나란히 보여줍니다. example이 있으면 입력 전 예시 안내. */
export function TransferFormula({ results, example }: { results: TransferResult[]; example?: ReactNode }) {
  return (
    <FormulaTable
      label="연도별 양도소득세 계산식"
      title={TRANSFER_TITLE}
      formula={transferFormula}
      guide={example ? <p className="mt-2 text-xs text-subtle">{example}</p> : undefined}
      changedNote="노란 칸 = 올해와 달라지는 값 · 각 칸 아래 작은 글씨 = 실제 숫자로 쓴 계산식"
      results={results}
      columns={results.map((r) => ({
        title: (
          <>
            {r.year}
            <span className="block text-[10px] font-normal text-subtle">
              보유 {r.holdingYears}년{r.residenceYears ? ` · 거주 ${r.residenceYears}년` : ''}
            </span>
          </>
        ),
        badge: r.proposal ? '세제개편안' : '현행',
        highlight: r.proposal,
      }))}
      rows={ROWS}
      groups={GROUPS}
      total={{ label: '총 납부세액', help: '양도소득세 + 지방소득세. 집을 팔 때 한 번 내요.', value: (r) => r.total, format: (n) => `${w(n)}원` }}
      totalOnTop
      delta={{ label: '올해 대비', help: '올해(현행 세법) 팔 때와 비교해 늘거나 줄어든 금액과 비율이에요. 양도가액·취득가액은 그대로라고 가정했어요.', baseText: '기준' }}
      notes={[
        '내년 이후는 가격이 그대로라고 가정하고 보유기간(살고 있다면 거주기간도)만 1년씩 늘려 계산했습니다.',
        '2027년 이후는 2026.12.2 국회를 통과한 세제개편안 기준입니다. 장기보유특별공제 개편·한도는 2028.1.1 이후 양도분부터, 10년 거주 1주택 기본공제 2,500만(양도가 30억 이하)은 2027년부터 반영했습니다.',
        '다주택·비조정 주택의 개편 공제율(보유 1%·거주 2% 중 큰 쪽)과 한도의 적용 범위는 자료마다 표현이 달라 확인이 필요합니다.',
        '기간은 만 년 단위로 계산합니다. 2년·3년 같은 기준일 직전·직후라면 날짜를 꼭 따로 확인하세요.',
        '다주택 중과: 2026년 5월 10일~12월 31일에 팔고 2027년에 예정신고나 확정신고를 하면 +5/+10%p입니다(소득세법 부칙 제14조제2항). 2026년에 신고할 때는 +20/+30%p입니다. 대상 주택은 시행령으로 정해져 2년 이상 보유한 집으로 보았습니다. 2027년부터는 개편안 단계 중과(2027 +5/+10%p, 2028 +10/+15%p, 2029~ +20/+30%p)와 장기보유특별공제 배제를 적용했습니다.',
        '참고용이며 실제 세액과 다를 수 있습니다.',
      ]}
    />
  );
}
