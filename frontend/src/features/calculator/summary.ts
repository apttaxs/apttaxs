import { labelOf } from '../../lib/labels';
import { formatWon } from '../../lib/money';
import { formatMonths, formatPeriod } from '../../lib/period';
import { isHousing, type CalcFormValues } from './schema';

export interface SummarySection {
  index: number;
  title: string;
  rows: [label: string, value: string][];
}

const yn = (b: boolean) => (b ? '예' : '아니오');

/** 입력 요약 (④ 확인 단계와 데스크톱 요약 패널이 함께 사용). 화면에 보이는 필드만 보여줍니다. */
export function buildSummary(v: CalcFormValues): SummarySection[] {
  const housing = isHousing(v.asset_type);
  const house = v.asset_type === 'HOUSE';
  const expenseTotal = Object.values(v.expenses).reduce((a, b) => a + (b || 0), 0);

  const asset: SummarySection['rows'] = [
    ['자산 종류', labelOf('AssetType', v.asset_type)],
    ['취득 원인', labelOf('AcquisitionCause', v.acquisition_cause)],
  ];
  if (v.asset_type === 'LAND') asset.push(['비사업용 토지', yn(v.is_non_business_land)]);
  if (v.is_unregistered) asset.push(['미등기 양도', '예']);

  const amount: SummarySection['rows'] = [
    ['취득가액', formatWon(v.acquisition_price)],
    ['양도가액', formatWon(v.transfer_price)],
    ['필요경비', formatWon(expenseTotal)],
  ];
  if (v.ui.joint_ownership) amount.push(['지분율', `${v.ownership_ratio}%`]);

  const period: SummarySection['rows'] = [
    ['취득일', v.acquisition_date ?? '-'],
    ['양도일', v.transfer_date ?? '-'],
  ];
  const held = formatPeriod(v.acquisition_date, v.transfer_date);
  if (held) period.push(['보유기간', held]);
  if (v.acquisition_cause === 'INHERITANCE') period.push(['피상속인 취득일', v.decedent_acquisition_date ?? '-']);
  if (housing) {
    period.push(['보유 주택 수', `${v.house_count}채`]);
    if (v.ui.sido && v.ui.sigungu) period.push(['소재지', `${v.ui.sido} ${v.ui.sigungu}`]);
    period.push(['조정지역(취득/양도)', `${yn(v.is_regulated_at_acquisition)} / ${yn(v.is_regulated_at_transfer)}`]);
  }
  if (house) period.push(['거주기간', formatMonths(v.residence_months)]);
  if (house && v.house_count === 2 && v.is_temporary_two_house)
    period.push(['일시적 2주택', `예 (신규 취득 ${v.new_house_acquisition_date ?? '-'})`]);
  if (house && v.house_count >= 2 && v.is_regulated_at_transfer && v.surcharge_excluded) period.push(['중과 배제 주택', '예']);
  if (v.ui.other_transfer_this_year) period.push(['남은 기본공제', formatWon(v.remaining_basic_deduction)]);

  return [
    { index: 0, title: '자산 정보', rows: asset },
    { index: 1, title: '금액 정보', rows: amount },
    { index: 2, title: '보유·거주', rows: period },
  ];
}
