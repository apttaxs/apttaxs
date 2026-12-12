import type { ReactNode } from 'react';

import { exactWon as w, FormulaLine, FormulaTable, shortWon, StepHead, Term, TermBox, type FormulaGroup, type FormulaRow, type Link } from '../FormulaTable';
import { pct } from '../types';
import type { AcquisitionColumn } from './engine';

type Group = 1 | 2;
type Row = FormulaRow<AcquisitionColumn> & { group: Group };

const p = (rate: number) => pct(Math.round(rate * 10000) / 10000);
const dash = <span className="text-subtle">—</span>;

const ROWS: Row[] = [
  {
    op: '',
    id: 'price',
    group: 1,
    label: '취득가액',
    help: '실제로 사고판 금액(계약서상 매매가)이에요. 취득세는 이 금액에서 출발해요.',
    value: (r) => shortWon(r.price),
    core: true,
  },
  {
    op: '×',
    id: 'rate',
    group: 1,
    label: '세율',
    help: (
      <>
        무엇을 사는지, 사고 나면 몇 채가 되는지, 이번에 사는 집이 조정대상지역인지로 정해져요.
        <span className="mt-1 block">주택 1채: 6억 이하 1% · 9억 초과 3% · 그 사이는 가격에 비례(억 × 2/3 − 3%)</span>
        <span className="mt-1 block">2주택: 조정지역 8% · 비조정 1~3% (일시적 2주택은 1~3%)</span>
        <span className="mt-1 block">3주택: 조정지역 12% · 비조정 8%</span>
        <span className="mt-1 block">4주택 이상: 지역 상관없이 12%</span>
        <span className="mt-1 block">오피스텔: 주택 수 상관없이 4%</span>
      </>
    ),
    value: (r) => <span className={r.heavy ? 'font-bold text-danger' : undefined}>{p(r.rate)}</span>,
    sub: (r) => (r.rateFormula ? `${r.rateLabel} · ${r.rateFormula}` : r.rateLabel),
    core: true,
    emphasis: true,
  },
  {
    op: '=',
    id: 'acqTax',
    group: 1,
    label: '취득세',
    help: '취득가액 × 세율이에요. 10원 미만은 버려요.',
    value: (r) => w(r.acqTax),
    sub: (r) => `${w(r.price)} × ${p(r.rate)}`,
    strong: true,
  },
  {
    op: '−',
    id: 'reduction',
    group: 1,
    label: '생애최초 감면',
    help: (
      <>
        본인·배우자 모두 집을 산 적이 없는 세대가 12억 이하 주택을 처음 살 때 취득세를 최대 200만 원 빼 줘요(2026년 연장 확정).
        <span className="mt-1 block">3개월 안에 전입하고 3년 이상 살아야 해요. 지키지 않으면 감면받은 세금을 다시 내요.</span>
      </>
    ),
    value: (r) => (r.reduction ? w(r.reduction) : dash),
    sub: (r) => (r.reduction ? '최대 200만' : r.reductionNote),
    hideIfZero: (r) => r.reduction,
  },
  {
    op: '+',
    id: 'edu',
    group: 2,
    label: '지방교육세',
    help: (
      <>
        취득세와 함께 내는 지방세예요.
        <span className="mt-1 block">1~3% 세율이면 취득세 × 10%, 중과(8·12%)나 오피스텔이면 취득가액 × 0.4%</span>
      </>
    ),
    value: (r) => w(r.eduTax),
    sub: (r) => (r.kind === 'officetel' || r.heavy ? `${w(r.price)} × 0.4%` : '취득세 × 10%'),
  },
  {
    op: '+',
    id: 'farm',
    group: 2,
    label: '농어촌특별세',
    help: (
      <>
        주택은 전용면적 85㎡를 넘을 때만 내요(85㎡ 이하는 비과세).
        <span className="mt-1 block">주택: 1~3% 세율 0.2% · 8% 중과 0.6% · 12% 중과 1.0%</span>
        <span className="mt-1 block">오피스텔: 면적 상관없이 0.2%</span>
      </>
    ),
    value: (r) => (r.farmTax ? w(r.farmTax) : dash),
    sub: (r) => (r.farmTax ? `${w(r.price)} × ${p(r.farmRate)}` : '85㎡ 이하 비과세'),
  },
];

const GROUPS: Record<Group, FormulaGroup> = {
  1: { title: '① 취득세 구하기', tone: 'primary' },
  2: { title: '② 함께 내는 세금', tone: 'subtle' },
};

const formula = (link: Link) => (
  <>
    <FormulaLine first>
      <StepHead tone="primary" rows={['acqTax']} link={link}>① 취득세</StepHead> =
      <TermBox row="acqTax" link={link} title="취득가액 × 세율 = 취득세">
        <Term rows={['price']} link={link}>취득가액</Term> × <Term hi rows={['rate']} link={link}>세율</Term>
      </TermBox>
      − <Term rows={['reduction']} link={link}>감면</Term>
    </FormulaLine>
    <FormulaLine>
      <StepHead tone="subtle" rows={['edu', 'farm']} link={link}>② 총 납부세액</StepHead> = 취득세 + <Term rows={['edu']} link={link}>지방교육세</Term> +{' '}
      <Term rows={['farm']} link={link}>농어촌특별세</Term>
    </FormulaLine>
  </>
);

/** 취득세 수식을 한 줄씩 펼쳐 지금 사면 내는 세금을 보여줍니다. */
export function AcquisitionFormula({ result, example }: { result: AcquisitionColumn; example?: ReactNode }) {
  return (
    <FormulaTable
      label="취득세 계산식"
      title="취득세는 이렇게 계산해요"
      formula={formula}
      guide={<p className="mt-2 text-xs text-subtle">{example ?? '각 칸 아래 작은 글씨는 실제 숫자로 쓴 계산식이에요.'}</p>}
      results={[result]}
      columns={[{ title: result.title, badge: result.badge }]}
      rows={ROWS}
      groups={GROUPS}
      total={{ label: '총 납부세액', help: '취득세 + 지방교육세 + 농어촌특별세. 잔금일(취득일)부터 60일 안에 시·군·구청에 신고하고 내요.', value: (r) => r.total, format: (n) => `${w(n)}원` }}
      notes={[...result.notes, '참고용이며 실제 세액과 다를 수 있습니다. 증여·상속·법인 취득은 세율이 달라요.']}
    />
  );
}
