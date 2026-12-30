import { FormulaLine, FormulaTable, shortWon, StepHead, Term, TermBox, type FormulaGroup, type FormulaRow } from '../FormulaTable';
import { pct } from '../types';
import { isProposalYear, type HoldingResult } from './engine';

type Group = 1 | 2 | 3;
type Row = FormulaRow<HoldingResult> & { group: Group };

const noTax = (r: HoldingResult) => r.comp.base <= 0;
const dash = <span className="text-subtle">—</span>;

const ROWS: Row[] = [
  { op: '', id: 'price', group: 1, label: '공시가격', help: '정부가 매년 1월 1일 기준으로 정해 발표하는 집값이에요. 보통 시세보다 낮고, 재산세·종부세 모두 이 금액에서 출발해요.', value: (r) => shortWon(r.comp.totalPrice), core: true },
  { op: '−', id: 'deduction', group: 1, label: '기본공제', help: <>공시가격에서 세금 없이 빼 주는 금액이에요. 이 금액 이하면 종부세가 없어요.<span className="mt-1 block">현행: 1주택 12억 · 다주택 9억</span><span className="mt-1 block">개편안: 실거주 1주택 14억 · 비거주 1주택 12억(공시가격 14억 이하면 종부세 없음) · 다주택 4억 + 5억 × (사는 집 비중)</span></>, value: (r) => shortWon(r.comp.deduction), sub: (r) => r.comp.deductionNote, key: (r) => r.comp.deduction, core: true },
  { op: '×', id: 'ratio', group: 1, label: '공정시장가액비율', help: <>공제하고 남은 금액 중 몇 %에만 세금을 매길지 정하는 비율이에요.<span className="mt-1 block">현행 60% → 2027년 70% → 2028년 70%(3주택 이상·조정지역 2주택은 80%)</span></>, value: (r) => pct(r.comp.fairRatio), sub: (r) => r.comp.fairNote, key: (r) => r.comp.fairRatio, core: true },
  { op: '=', id: 'base', group: 1, label: '과세표준', help: <>세율을 곱하는 실제 기준 금액이에요.<span className="mt-1 block">(공시가격 − 기본공제) × 공정시장가액비율</span></>, value: (r) => (noTax(r) ? '0원' : shortWon(r.comp.base)), strong: true },
  {
    op: '×',
    id: 'rate', group: 2, label: '세율 (구간별 누진)', help: <>과세표준을 구간으로 나눠 구간마다 다른 세율을 곱해 더해요. 전체에 한 세율을 곱하지 않아요.<span className="mt-1 block">예) 과세표준 10억 = 3억×0.5% + 3억×0.7% + 4억×1.0% = 760만</span><span className="mt-1 block">'최고'는 가장 높은 구간의 세율, '실제 평균'은 산출세액 ÷ 과세표준이에요.</span></>,
    value: (r) => (noTax(r) ? dash : `최고 ${pct(r.comp.rateTop)}`),
    sub: (r) => (noTax(r) ? '' : `실제 평균 ${pct(Math.round((r.comp.gross / r.comp.base) * 10000) / 10000)} · ${r.comp.rateNote}`),
    key: (r) => (noTax(r) ? 0 : r.comp.rateTop),
    core: true,
  },
  { op: '=', id: 'gross', group: 2, label: '산출세액', help: '과세표준에 세율을 적용해 나온 금액이에요. 여기서 아래 항목들을 빼서 실제 낼 종부세가 정해져요.', value: (r) => (noTax(r) ? dash : shortWon(r.comp.gross)) },
  { op: '−', id: 'propCredit', group: 2, label: '재산세 중복분', help: '공제를 넘는 부분은 재산세(지방세)와 종부세(국세)를 둘 다 내게 돼요. 그 겹치는 부분의 재산세만큼 종부세에서 빼 줘요. 재산세는 그대로 내요.', value: (r) => (noTax(r) ? dash : shortWon(r.comp.propertyCredit)), sub: () => '재산세와 겹치는 부분' },
  {
    op: '−',
    id: 'credit', group: 2, label: '1주택 세액공제', help: <>1주택자만 받는 할인이에요. 고령자(60세 20% · 65세 30% · 70세 40%) + 기간(5년 20% · 10년 40% · 15년 50%), 합쳐서 최대 80%.<span className="mt-1 block">현행은 보유기간, 개편안은 거주기간 기준이에요(2027년 경과기간·한도 800만, 2028년 한도 600만).</span></>,
    value: (r) => (noTax(r) ? dash : shortWon(r.comp.creditAmt)),
    sub: (r) => r.comp.creditNote,
    hideIfZero: (r) => r.comp.creditAmt,
  },
  { op: '−', id: 'cap', group: 2, label: '세부담상한', help: <>올해 재산세 + 종부세가 작년의 150%를 넘으면, 넘는 만큼 종부세에서 빼 줘요. 표의 금액은 상한이 아니라 '깎인 금액'이에요.<span className="mt-1 block">2026년은 작년 자료가 없어 적용하지 않아요.</span></>, value: (r) => (r.comp.capCut ? shortWon(r.comp.capCut) : dash), sub: () => '전년의 150% 초과분을 뺀 금액', hideIfZero: (r) => r.comp.capCut },
  { op: '=', id: 'comp', group: 2, label: '종합부동산세', help: '12월에 국세청에 내는 국세예요. 산출세액에서 재산세 중복분·세액공제·세부담상한을 뺀 금액이에요.', value: (r) => shortWon(r.comp.tax), strong: true },
  { op: '+', id: 'farm', group: 3, label: '농어촌특별세', help: '종부세에 20%가 따라붙는 국세예요. 종부세와 함께 고지돼요.', value: (r) => shortWon(r.comp.farm), sub: () => '종부세 × 20%' },
  { op: '+', id: 'property', group: 3, label: '재산세', help: '7월·9월에 시·군·구청에 내는 지방세예요. 도시지역분(과세표준 × 0.14%)과 지방교육세(재산세 × 20%)를 포함해요. 개편 대상이 아니라 세 해 모두 같아요.', value: (r) => shortWon(r.propertyTax), sub: () => '지방교육세 등 포함 · 개편 없음' },
];

const GROUPS: Record<Group, FormulaGroup> = {
  1: { title: '① 과세표준 구하기', tone: 'primary' },
  2: { title: '② 종부세 구하기', tone: 'deduct' },
  3: { title: '③ 함께 내는 세금', tone: 'subtle' },
};

/** 종부세 수식을 한 줄씩 펼쳐 2026~2029년을 나란히 보여줍니다. */
export function HoldingFormula({ results }: { results: HoldingResult[] }) {
  return (
    <FormulaTable
      label="연도별 보유세 계산식"
      title="종합부동산세는 이렇게 계산해요"
      formula={(link) => (
        <>
          <FormulaLine first>
            <StepHead tone="primary" rows={['base']} link={link}>① 과세표준</StepHead> = (<Term rows={['price']} link={link}>공시가격</Term>−
            <Term hi rows={['deduction']} link={link}>기본공제</Term>) × <Term hi rows={['ratio']} link={link}>공정시장가액비율</Term>
          </FormulaLine>
          <FormulaLine>
            <StepHead tone="deduct" rows={['comp']} link={link}>② 종부세</StepHead> =
            <TermBox row="gross" link={link} title="과세표준 × 세율 = 산출세액">
              <Term rows={['base']} link={link}>과세표준</Term> × <Term hi rows={['rate']} link={link}>세율</Term>
            </TermBox>
            − <Term rows={['propCredit', 'credit', 'cap']} link={link}>세액공제 등</Term>
          </FormulaLine>
        </>
      )}
      guide={<p className="mt-2 text-xs text-subtle">공식의 항목이나 표의 항목에 마우스를 올리면 서로 짝이 되는 곳이 함께 표시돼요. 점선 상자(과세표준 × 세율)가 표의 '산출세액'이에요.</p>}
      changedNote="노란 칸은 2026 세제개편안으로 올해와 달라지는 값입니다."
      results={results}
      columns={results.map((r) => ({ title: r.year, badge: isProposalYear(r.year) ? '세제개편안' : '현행', highlight: isProposalYear(r.year) }))}
      rows={ROWS}
      groups={GROUPS}
      total={{
        label: '보유세 합계',
        help: '1년 동안 집을 갖고 있어서 내는 세금 전부예요. 재산세(7·9월) + 종부세(12월). 종부세가 없어도 집이 있으면 재산세는 내요.',
        value: (r) => r.total,
        parts: [
          {
            label: '재산세 (7·9월)',
            help: '집이 있으면 누구나 내는 지방세예요. 기본공제가 없어서 공시가격이 낮아도 나와요. 도시지역분·지방교육세 포함.',
            value: (r) => shortWon(r.propertyTax),
          },
          {
            label: '종부세 (12월)',
            help: '공시가격이 기본공제를 넘는 사람만 내는 국세예요. 농어촌특별세(종부세 × 20%) 포함.',
            value: (r) => (noTax(r) ? <span className="text-subtle">없음</span> : shortWon(r.comprehensiveTax)),
            sub: (r) => (!noTax(r) ? '' : r.comp.exempt ? `공시가격 ${shortWon(r.comp.threshold)} 이하 비과세` : `기본공제 ${shortWon(r.comp.deduction)} 이하`),
          },
        ],
      }}
      totalOnTop
      delta={{ label: '올해 대비', help: '2026년(현행 세법)과 비교해 늘거나 줄어든 금액과 비율이에요. 공시가격은 그대로라고 가정했어요.', baseText: '기준' }}
      notes={[
        '2027년 이후는 세제개편안 기준입니다. 공정시장가액비율(2027년 70%, 2028년부터 70~80%)은 시행령으로 정해지는 예정값이라 달라질 수 있고, 2029년부터는 2028년 규칙이 그대로 이어진다고 가정했습니다. 공시가격은 2026년과 같고 나이·보유·거주 기간은 해마다 1년씩 늘어난다고 보았습니다.',
        "금액은 만 원 단위로 반올림해 보여 줍니다. 세율은 누진세율이라 구간마다 다른 세율을 곱해 더합니다. '최고'는 과세표준이 걸친 가장 높은 구간, '실제 평균'은 산출세액 ÷ 과세표준입니다.",
        ...new Set(results.flatMap((r) => r.notes)),
      ]}
    />
  );
}
