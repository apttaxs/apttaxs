/**
 * 주택 유상취득(매매) 취득세 계산 — 개인 기준 (지방세법 제11조·제13조의2, 지방교육세·농어촌특별세 포함).
 * 오피스텔은 살 때 업무시설(4%)로 계산합니다.
 * 참고용 단순화: 법인·증여·상속, 공시가 1억 이하 주택 중과 배제 등은 반영하지 않습니다.
 */
import { floor10, pct, type TaxLine } from '../types';

/** 이번 취득 주택을 포함한 세대 보유 주택 수 (4 = 4주택 이상) */
export type HouseCount = 1 | 2 | 3 | 4;

/** 무엇을 사나요: 주택(아파트·주상복합·빌라) / 오피스텔 */
export type PropertyKind = 'house' | 'officetel';

export interface AcquisitionInput {
  /** 기본 주택 */
  kind?: PropertyKind;
  price: number;
  houseCount: HouseCount;
  /** 취득하는 주택이 조정대상지역에 있음 */
  regulated: boolean;
  /** 일시적 2주택(종전 주택을 기한 내 처분 예정) */
  temporaryTwo: boolean;
  /** 전용면적 85㎡ 초과 (농어촌특별세 과세) */
  over85: boolean;
  /** 생애최초 주택 구입 감면 신청 */
  firstHome: boolean;
}

export interface AcquisitionResult {
  kind: PropertyKind;
  houseCount: HouseCount;
  price: number;
  rate: number;
  rateLabel: string;
  /** 세율 칸 아래 실제 숫자 식(6억~9억 구간) */
  rateFormula: string;
  heavy: boolean;
  acqTax: number;
  reduction: number;
  /** 감면 받지 못한 사유(생애최초를 골랐는데 대상 아님) */
  reductionNote: string;
  eduRate: number;
  eduTax: number;
  farmRate: number;
  farmTax: number;
  lines: TaxLine[];
  total: number;
  notes: string[];
}

/** 오피스텔(업무시설) 취득세 4% · 지방교육세 0.4% · 농어촌특별세 0.2% = 4.6% */
export const OFFICETEL = { rate: 0.04, edu: 0.004, farm: 0.002 };

export const FIRST_HOME_PRICE_LIMIT = 1_200_000_000;
export const FIRST_HOME_REDUCTION_LIMIT = 2_000_000;

const EOK = 100_000_000;

/** 1~3% 표준세율. 6억 초과 9억 이하는 (취득가액 × 2/3억 − 3)%를 소수점 넷째 자리까지 */
export function standardRate(price: number): number {
  if (price <= 6 * EOK) return 0.01;
  if (price <= 9 * EOK) {
    const percent = Math.round(((price * 2) / (3 * EOK) - 3) * 10000) / 10000;
    return percent / 100;
  }
  return 0.03;
}

/** 중과 여부와 세율 */
export function acquisitionRate(input: Pick<AcquisitionInput, 'price' | 'houseCount' | 'regulated' | 'temporaryTwo'>) {
  const { price, houseCount, regulated, temporaryTwo } = input;
  if (houseCount === 1 || (houseCount === 2 && (temporaryTwo || !regulated))) {
    return { rate: standardRate(price), heavy: false, label: houseCount === 1 ? '1주택 표준세율' : regulated ? '일시적 2주택 표준세율' : '비조정지역 2주택 표준세율' };
  }
  if (houseCount === 2) return { rate: 0.08, heavy: true, label: '조정대상지역 2주택 중과' };
  if (houseCount === 3) return regulated ? { rate: 0.12, heavy: true, label: '조정대상지역 3주택 중과' } : { rate: 0.08, heavy: true, label: '비조정지역 3주택 중과' };
  return { rate: 0.12, heavy: true, label: '4주택 이상 중과' };
}

/** 6억~9억 구간 세율 식: "8 × 2/3 − 3 = 2.3333%" */
function rateFormulaOf(price: number, rate: number, heavy: boolean): string {
  if (heavy || price <= 6 * EOK || price > 9 * EOK) return '';
  const eok = Math.round((price / EOK) * 10000) / 10000;
  return `${eok} × 2/3 − 3 = ${Number((rate * 100).toFixed(4))}%`;
}

export function calcAcquisition(input: AcquisitionInput): AcquisitionResult {
  const { price, houseCount, over85, firstHome } = input;
  const kind = input.kind ?? 'house';
  const office = kind === 'officetel';
  const { rate, heavy, label } = office ? { rate: OFFICETEL.rate, heavy: false, label: '오피스텔(업무시설) 4%' } : acquisitionRate(input);
  const notes: string[] = [];

  const acqTax = floor10(price * rate);
  // 지방교육세: 표준세율 구간은 취득세의 10%, 중과(8·12%)·오피스텔(4%)은 과세표준의 0.4%
  const eduRate = office || heavy ? 0.004 : rate * 0.1;
  const eduTax = floor10(price * eduRate);
  // 농어촌특별세: 주택은 전용 85㎡ 초과만(표준 0.2%, 8% 중과 0.6%, 12% 중과 1.0%), 오피스텔은 면적 상관없이 0.2%
  const farmRate = office ? OFFICETEL.farm : !over85 ? 0 : !heavy ? 0.002 : rate === 0.08 ? 0.006 : 0.01;
  const farmTax = floor10(price * farmRate);

  const lines: TaxLine[] = [
    { label: '취득세', amount: acqTax, rate: pct(rate), note: label },
    { label: '지방교육세', amount: eduTax, rate: pct(eduRate), note: heavy ? '중과: 과세표준 × 0.4%' : '취득세 × 10%' },
    {
      label: '농어촌특별세',
      amount: farmTax,
      rate: over85 ? pct(farmRate) : undefined,
      note: over85 ? '전용 85㎡ 초과' : '전용 85㎡ 이하 비과세',
    },
  ];

  let reduction = 0;
  let reductionNote = '';
  if (firstHome && !office) {
    if (houseCount !== 1) reductionNote = '1주택일 때만';
    else if (price > FIRST_HOME_PRICE_LIMIT) reductionNote = '12억 초과라 대상 아님';
    if (houseCount !== 1) notes.push('생애최초 감면은 1주택(무주택 세대의 첫 구입)일 때만 적용됩니다.');
    else if (price > FIRST_HOME_PRICE_LIMIT) notes.push('생애최초 감면은 취득가액 12억 원 이하 주택만 적용됩니다.');
    else {
      reduction = Math.min(acqTax, FIRST_HOME_REDUCTION_LIMIT);
      lines.push({ label: '생애최초 감면', amount: reduction, minus: true, note: '취득세 200만 원 한도' });
      notes.push('생애최초 감면은 3개월 내 전입·3년 내 실거주 등 요건을 지키지 않으면 추징됩니다.');
    }
  }

  if (price > 6 * EOK && price <= 9 * EOK && !heavy) notes.push('6억 초과 9억 이하 구간은 가격에 따라 세율이 1~3% 사이로 달라집니다.');
  if (heavy) notes.push('일시적 2주택, 공시가격 1억 원 이하 주택 등은 중과 대상에서 제외될 수 있습니다.');

  if (office) {
    notes.push('오피스텔은 주거용으로 써도 살 때는 업무시설로 보고 4%(교육세·농특세 포함 4.6%)를 냅니다. 다주택 중과는 없어요.');
    notes.push('2020.8.12 이후 산 주거용 오피스텔(재산세를 주택으로 내는 경우)은 나중에 다른 주택을 살 때 주택 수에 포함됩니다.');
  }

  const total = acqTax + eduTax + farmTax - reduction;
  return {
    kind,
    houseCount,
    price,
    rate,
    rateLabel: label,
    rateFormula: rateFormulaOf(price, rate, heavy),
    heavy,
    acqTax,
    reduction,
    reductionNote,
    eduRate,
    eduTax,
    farmRate,
    farmTax,
    lines,
    total,
    notes,
  };
}

/** 계산식 표 열: 지금 사면 내는 세금 */
export interface AcquisitionColumn extends AcquisitionResult {
  title: string;
  badge: string;
}

const COUNT_TITLE: Record<HouseCount, string> = { 1: '1주택', 2: '2주택', 3: '3주택', 4: '4주택 이상' };

/** 지금 사면 내는 취득세(화면에 보이지 않는 선택은 계산에 쓰지 않음) */
export function calcAcquisitionNow(v: AcquisitionInput): AcquisitionColumn {
  const office = v.kind === 'officetel';
  const n = v.houseCount;
  const r = calcAcquisition({
    ...v,
    regulated: !office && n >= 2 && n <= 3 && v.regulated,
    temporaryTwo: !office && n === 2 && v.regulated && v.temporaryTwo,
    firstHome: !office && n === 1 && v.firstHome,
  });
  return { ...r, title: '지금 사면', badge: office ? '오피스텔' : `취득 후 ${COUNT_TITLE[n]}` };
}
