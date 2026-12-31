/**
 * 주택 보유세(매년 부과) — 재산세(7·9월) + 종합부동산세(12월), 개인 기준.
 *
 * 종부세 큰 틀: (공시가격 − 기본공제) × 공정시장가액비율 × 세율 − 재산세 중복분 − 세액공제
 *
 * 연도별 규칙
 *  - 2026년 이전 귀속: 현행 세법
 *  - 2027년 귀속: 2026 세제개편안(2026.12.2 국회 통과)의 경과 단계. 공정시장가액비율은 시행령 예정값
 *  - 2028년 이후 귀속: 같은 수정안의 최종 단계(2029년~도 2028년 규칙이 이어진다고 가정)
 *
 * 표는 TABLE_YEARS(2026~2029)를 보여 줍니다. 입력한 나이·기간은 첫 해(2026년) 기준입니다.
 *
 * 간소화: 공시가격은 합계로 받고 주택 수만큼 똑같이 나눠 재산세를 계산합니다.
 * 지역자원시설세(소방분), 부부 공동명의 특례, 합산배제 주택은 반영하지 않습니다.
 * 재산세는 개편 대상이 아니므로 세 해 모두 현행 규정을 적용합니다.
 */
import { floor10, pct, TABLE_YEARS, type TaxLine } from '../types';

export type TaxYear = number;
/** 현행 세법이 적용되는 마지막 연도 — 이후는 2026 세제개편안 */
export const CURRENT_LAW_LAST_YEAR = 2026;
/** 확정 세법이 아닌(개편안 기준) 연도 */
export const isProposalYear = (y: TaxYear) => y > CURRENT_LAW_LAST_YEAR;


/** 1 = 1채(1세대1주택으로 봄), 2 = 2채, 3 = 3채 이상 */
export type HouseCount = 1 | 2 | 3;

export interface HoldingInput {
  houseCount: HouseCount;
  /** 본인 명의 주택 공시가격 합계 */
  totalPrice: number;
  /** 1채: 실제 거주 여부 */
  residing: boolean;
  /** 2채 이상: 그중 거주 중인 주택의 공시가격(없으면 0) */
  residingPrice: number;
  /** 2채: 조정대상지역 주택 포함 — 2028년 공정시장가액비율 80% 판정 */
  adjusted: boolean;
  /** 세액공제(1채만): 첫 해(2026년) 기준 만 나이·보유·거주 연수, 이후 연도는 1년씩 가산 */
  age: number;
  holdingYears: number;
  residenceYears: number;
}

/** 수식 한 줄씩 보여주기 위한 종부세 분해 */
export interface CompBreakdown {
  totalPrice: number;
  deduction: number;
  deductionNote: string;
  /** 공시가격 합계가 과세 기준선(1주택 14억·다주택 9억) 이하라 종부세를 내지 않음 */
  exempt: boolean;
  /** 과세 기준선(1주택 14억·다주택 9억) */
  threshold: number;
  fairRatio: number;
  fairNote: string;
  /** 과세표준 */
  base: number;
  /** 적용된 누진 구간의 최저·최고 세율 */
  rateLow: number;
  rateTop: number;
  rateNote: string;
  /** 산출세액(과세표준 × 세율) */
  gross: number;
  /** 재산세 중복분 공제 */
  propertyCredit: number;
  /** 1주택 세액공제 */
  creditRate: number;
  creditAmt: number;
  creditNote: string;
  /** 세부담상한으로 뺀 금액 */
  capCut: number;
  /** 종부세 본세 */
  tax: number;
  /** 농어촌특별세 */
  farm: number;
}

export interface HoldingResult {
  year: TaxYear;
  /** 재산세 + 도시지역분 + 지방교육세 */
  propertyTax: number;
  /** 종합부동산세 + 농어촌특별세 */
  comprehensiveTax: number;
  comp: CompBreakdown;
  /** 세부담상한 비교용: 재산세 본세 + 종부세 본세 */
  capBase: number;
  lines: TaxLine[];
  total: number;
  notes: string[];
}

const EOK = 100_000_000;
const MAN = 10_000;

type Bracket = [limit: number, rate: number];

/** 누진세율: 구간별 세율 합산 */
function progressive(base: number, brackets: Bracket[]): number {
  let tax = 0;
  let prev = 0;
  for (const [limit, rate] of brackets) {
    if (base <= prev) break;
    tax += (Math.min(base, limit) - prev) * rate;
    prev = limit;
  }
  return tax;
}

/** 과세표준이 걸치는 최고 구간 세율 */
function topRate(base: number, brackets: Bracket[]): number {
  for (const [limit, rate] of brackets) if (base <= limit) return rate;
  return brackets[brackets.length - 1][1];
}

// ───────────────────────── 재산세 (세 해 공통) ─────────────────────────

const PROPERTY_STANDARD: Bracket[] = [
  [6_000 * MAN, 0.001],
  [15_000 * MAN, 0.0015],
  [3 * EOK, 0.0025],
  [Infinity, 0.004],
];
/** 1세대1주택 특례세율(공시가격 9억 이하) */
const PROPERTY_SPECIAL: Bracket[] = [
  [6_000 * MAN, 0.0005],
  [15_000 * MAN, 0.001],
  [3 * EOK, 0.002],
  [Infinity, 0.0035],
];

/** 재산세 공정시장가액비율: 일반 60%, 1세대1주택 특례 43~45% */
export function propertyRatio(price: number, oneHousehold: boolean): number {
  if (!oneHousehold) return 0.6;
  if (price <= 3 * EOK) return 0.43;
  if (price <= 6 * EOK) return 0.44;
  return 0.45;
}

// ───────────────────────── 종합부동산세 세율표 ─────────────────────────

/** 현행: 2주택 이하 */
const COMP_GENERAL: Bracket[] = [
  [3 * EOK, 0.005],
  [6 * EOK, 0.007],
  [12 * EOK, 0.01],
  [25 * EOK, 0.013],
  [50 * EOK, 0.015],
  [94 * EOK, 0.02],
  [Infinity, 0.027],
];
/** 현행: 3주택 이상(과세표준 12억 초과분 중과) — 2027년에도 3주택 이상은 이 표 */
const COMP_HEAVY: Bracket[] = [
  [3 * EOK, 0.005],
  [6 * EOK, 0.007],
  [12 * EOK, 0.01],
  [25 * EOK, 0.02],
  [50 * EOK, 0.03],
  [94 * EOK, 0.04],
  [Infinity, 0.05],
];
/** 2027년 경과세율(2주택 이하). 종합부동산세법(법률 제22153호, 2026.12.22) 제9조제1항제1호가목 원문 확인 */
const COMP_2027_TRANSITION: Bracket[] = [
  [3 * EOK, 0.005],
  [6 * EOK, 0.007],
  [12 * EOK, 0.013],
  [25 * EOK, 0.015],
  [50 * EOK, 0.02],
  [94 * EOK, 0.027],
  [Infinity, 0.035],
];
/** 2028년~: 주택 수와 무관하게 일원화. 같은 법 제9조제1항제2호 원문 확인 */
const COMP_2028_UNIFIED: Bracket[] = [
  [3 * EOK, 0.005],
  [6 * EOK, 0.007],
  [12 * EOK, 0.013],
  [25 * EOK, 0.02],
  [50 * EOK, 0.03],
  [94 * EOK, 0.04],
  [Infinity, 0.05],
];

// ───────────────────────── 9.1 수정안 파라미터 ─────────────────────────

export const REFORM = {
  /** 실거주 1세대1주택 기본공제 */
  residentOneHouse: 14 * EOK,
  /** 비거주 1세대1주택 기본공제(2026.12.2 국회 통과: 12억 유지) */
  nonResidentOneHouse: 12 * EOK,
  /** 1세대1주택 과세 기준선 — 거주 여부와 관계없이 공시가격이 이 금액 이하면 종부세 없음 */
  oneHouseThreshold: 14 * EOK,
  /** 다주택 과세 기준선(제7조제1항제3호) — 공시가격 합계가 이 금액 이하면 종부세 없음 */
  multiThreshold: 9 * EOK,
  /** 다주택 기본공제 = base + extra × (거주주택 공시가 ÷ 전체 공시가) */
  multiBase: 4 * EOK,
  multiExtra: 5 * EOK,
  /** 세액공제 금액 한도 */
  creditCap: { 2027: 800 * MAN, 2028: 600 * MAN } as Record<2027 | 2028, number>, // 2029~는 2028과 같음
  /** 세부담상한 (8.3 원안 200% → 9.1 수정안 150% 유지) */
  burdenCap: 1.5,
} as const;

// ───────────────────────── 세액공제(1세대1주택) ─────────────────────────

const ageRateOf = (age: number) => (age >= 70 ? 0.4 : age >= 65 ? 0.3 : age >= 60 ? 0.2 : 0);
const periodRateOf = (years: number) => (years >= 15 ? 0.5 : years >= 10 ? 0.4 : years >= 5 ? 0.2 : 0);

export interface CreditInfo {
  ageRate: number;
  /** 기간 공제율(현행: 장기보유 / 2027: max(보유÷2, 거주) / 2028: 거주) */
  periodRate: number;
  periodLabel: string;
  total: number;
  /** 세액공제 금액 한도(없으면 null) */
  cap: number | null;
}

/** 1세대1주택 세액공제율(고령자 + 기간, 합계 80% 한도) */
export function oneHouseCredit(age: number, holdingYears: number, residenceYears = 0, year: TaxYear = CURRENT_LAW_LAST_YEAR): CreditInfo {
  const ageRate = ageRateOf(age);
  let periodRate: number;
  let periodLabel: string;
  let cap: number | null = null;
  if (year <= CURRENT_LAW_LAST_YEAR) {
    periodRate = periodRateOf(holdingYears);
    periodLabel = '장기보유';
  } else if (year === 2027) {
    const hold = periodRateOf(holdingYears) / 2;
    const res = periodRateOf(residenceYears);
    periodRate = Math.max(hold, res);
    periodLabel = res >= hold ? '거주' : '보유(경과)';
    cap = REFORM.creditCap[2027];
  } else {
    periodRate = periodRateOf(residenceYears);
    periodLabel = '거주';
    cap = REFORM.creditCap[2028];
  }
  return { ageRate, periodRate, periodLabel, total: Math.min(0.8, ageRate + periodRate), cap };
}

// ───────────────────────── 연도별 규칙 ─────────────────────────

const eok = (n: number) => `${(n / EOK).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}억`;

/** 종부세 기본공제 */
export function deductionFor(year: TaxYear, input: HoldingInput): { amount: number; note: string; exempt?: boolean } {
  const one = input.houseCount === 1;
  if (year <= CURRENT_LAW_LAST_YEAR) return one ? { amount: 12 * EOK, note: '1주택 12억' } : { amount: 9 * EOK, note: '다주택 9억' };
  if (one) {
    return input.residing
      ? { amount: REFORM.residentOneHouse, note: '실거주 1주택' }
      : input.totalPrice <= REFORM.oneHouseThreshold
        ? { amount: REFORM.nonResidentOneHouse, note: '비거주 1주택 · 14억 이하 비과세', exempt: true }
        : { amount: REFORM.nonResidentOneHouse, note: '비거주 1주택' };
  }
  const residing = Math.min(input.residingPrice, input.totalPrice);
  const share = input.totalPrice > 0 ? residing / input.totalPrice : 0;
  const amount = Math.floor(REFORM.multiBase + REFORM.multiExtra * share);
  const exempt = input.totalPrice <= REFORM.multiThreshold;
  return { amount, note: `4억 + 5억 × 거주비중 ${Math.round(share * 100)}%${exempt ? ' · 9억 이하 비과세' : ''}`, exempt };
}

/** 종부세 공정시장가액비율 */
export function fairRatioFor(year: TaxYear, input: HoldingInput): { ratio: number; note: string } {
  if (year <= CURRENT_LAW_LAST_YEAR) return { ratio: 0.6, note: '' };
  if (year === 2027) return { ratio: 0.7, note: '' };
  if (input.houseCount === 3) return { ratio: 0.8, note: '3주택 이상' };
  if (input.houseCount === 2 && input.adjusted) return { ratio: 0.8, note: '조정지역 다주택' };
  return { ratio: 0.7, note: '' };
}

/** 종부세 세율표 */
function bracketsFor(year: TaxYear, input: HoldingInput, base: number): { brackets: Bracket[]; note: string } {
  const three = input.houseCount === 3;
  if (year <= CURRENT_LAW_LAST_YEAR) return three && base > 12 * EOK ? { brackets: COMP_HEAVY, note: '현행 3주택 이상 중과세율' } : { brackets: COMP_GENERAL, note: '현행 2주택 이하 세율' };
  if (year === 2027) return three ? { brackets: COMP_HEAVY, note: '3주택 이상 중과세율(현행 유지)' } : { brackets: COMP_2027_TRANSITION, note: '2027년 한시 중간단계 세율' };
  return { brackets: COMP_2028_UNIFIED, note: '주택 수 구분 없는 단일 세율' };
}

// ───────────────────────── 계산 ─────────────────────────

/**
 * 한 해 보유세. prev(전년 결과)가 있으면 세부담상한(150%)을 적용합니다.
 * startYear = 입력한 나이·기간의 기준 연도(올해). year가 그보다 뒤면 그만큼 1년씩 더합니다.
 */
export function calcHoldingYear(input: HoldingInput, year: TaxYear = CURRENT_LAW_LAST_YEAR, prev?: HoldingResult, startYear: number = year): HoldingResult {
  const totalPrice = Math.max(0, input.totalPrice);
  const one = input.houseCount === 1;
  const elapsed = Math.max(0, year - startYear);
  const age = input.age + elapsed;
  const holdingYears = input.holdingYears + elapsed;
  const residenceYears = input.residenceYears + (one && input.residing ? elapsed : 0);

  const notes: string[] = [];
  const lines: TaxLine[] = [];

  // ── 재산세: 합계를 주택 수만큼 똑같이 나눠 주택별로 계산 ──
  const parts = input.houseCount;
  const each = totalPrice / parts;
  const ratio = propertyRatio(each, one);
  const propBase = Math.floor(each * ratio);
  const special = one && each <= 9 * EOK;
  const propMain = floor10(progressive(propBase, special ? PROPERTY_SPECIAL : PROPERTY_STANDARD)) * parts;
  const propStandardEquivalent = progressive(propBase, PROPERTY_STANDARD) * parts;
  const urban = floor10(propBase * 0.0014) * parts;
  const propBaseSum = propBase * parts;
  const propEdu = floor10(propMain * 0.2);
  const propertyTax = propMain + urban + propEdu;

  lines.push(
    { label: '재산세', amount: propMain, note: `과세표준 ${propBaseSum.toLocaleString('ko-KR')}원 (공시가격 × ${pct(ratio)}${one ? ' 1주택 특례' : ''})${special ? ' · 특례세율' : ''}` },
    { label: '도시지역분', amount: urban, rate: '0.14%', note: '도시지역 내 주택 기준' },
    { label: '지방교육세', amount: propEdu, rate: '20%', note: '재산세 × 20%' },
  );

  // ── 종합부동산세 ──
  const deduction = deductionFor(year, input);
  const fair = fairRatioFor(year, input);
  const exempt = deduction.exempt ?? false;
  const base = exempt ? 0 : Math.floor(Math.max(0, totalPrice - deduction.amount) * fair.ratio);
  const rate = bracketsFor(year, input, base);
  const comp: CompBreakdown = {
    totalPrice,
    deduction: deduction.amount,
    deductionNote: deduction.note,
    exempt,
    threshold: one ? REFORM.oneHouseThreshold : REFORM.multiThreshold,
    fairRatio: fair.ratio,
    fairNote: fair.note,
    base,
    rateLow: rate.brackets[0][1],
    rateTop: base > 0 ? topRate(base, rate.brackets) : 0,
    rateNote: rate.note,
    gross: 0,
    propertyCredit: 0,
    creditRate: 0,
    creditAmt: 0,
    creditNote: '',
    capCut: 0,
    tax: 0,
    farm: 0,
  };

  if (base > 0) {
    comp.gross = Math.floor(progressive(base, rate.brackets));

    // 재산세 중복분 공제 — 과세표준 × 재산세 공정시장가액비율 × 0.4% 비율로 안분
    const avgRatio = totalPrice > 0 ? propBaseSum / totalPrice : 0.6;
    const overlapShare = propStandardEquivalent > 0 ? Math.min(1, (base * avgRatio * 0.004) / propStandardEquivalent) : 0;
    comp.propertyCredit = Math.floor(propMain * overlapShare);

    let after = Math.max(0, comp.gross - comp.propertyCredit);
    if (one) {
      const c = oneHouseCredit(age, holdingYears, residenceYears, year);
      let amt = Math.floor(after * c.total);
      const capped = c.cap !== null && amt > c.cap;
      if (capped) amt = c.cap as number;
      after -= amt;
      comp.creditRate = c.total;
      comp.creditAmt = amt;
      if (c.total > 0) {
        comp.creditNote = [c.ageRate ? `고령 ${pct(c.ageRate)}` : '', c.periodRate ? `${c.periodLabel} ${pct(c.periodRate)}` : '', capped ? `한도 ${(c.cap as number) / MAN}만` : '']
          .filter(Boolean)
          .join(' + ')
          .replace(' + 한도', ' · 한도');
      }
    }
    comp.tax = floor10(after);

    // 세부담상한: (재산세 + 종부세) 본세가 전년의 150%를 넘으면 초과분을 종부세에서 뺌
    if (prev && prev.capBase > 0) {
      const limit = Math.floor(prev.capBase * REFORM.burdenCap);
      const cut = Math.min(comp.tax, Math.max(0, propMain + comp.tax - limit));
      if (cut > 0) {
        comp.capCut = cut;
        comp.tax = floor10(comp.tax - cut);
        notes.push(`세부담상한: 재산세+종부세가 전년(${prev.year}년)의 150%를 넘는 ${cut.toLocaleString('ko-KR')}원을 뺐습니다.`);
      }
    }
    comp.farm = floor10(comp.tax * 0.2);

    lines.push(
      { label: '종합부동산세 과세표준', amount: base, info: true, note: `(공시가격 ${eok(totalPrice)} − 공제 ${eok(deduction.amount)}) × ${pct(fair.ratio)}` },
      { label: '종합부동산세', amount: comp.tax },
      { label: '농어촌특별세', amount: comp.farm, rate: '20%', note: '종합부동산세 × 20%' },
    );
  } else if (totalPrice > 0) {
    lines.push({ label: '종합부동산세', amount: 0, note: `공시가격이 기본공제(${eok(deduction.amount)}) 이하라 과세되지 않습니다.` });
  }

  const comprehensiveTax = comp.tax + comp.farm;
  return { year, propertyTax, comprehensiveTax, comp, capBase: propMain + comp.tax, lines, total: propertyTax + comprehensiveTax, notes };
}

/** TABLE_YEARS(2026~2029)치. 세부담상한은 전년 결과에 이어서 적용합니다. */
export function calcHoldingYears(input: HoldingInput, years: number[] = TABLE_YEARS): HoldingResult[] {
  const out: HoldingResult[] = [];
  for (const y of years) out.push(calcHoldingYear(input, y, out[out.length - 1], years[0]));
  return out;
}

/** 현행 세법 1년치 */
export const calcHolding = (input: HoldingInput) => calcHoldingYear(input, CURRENT_LAW_LAST_YEAR);

// ───────────────────────── 부부 공동명의(반씩) ─────────────────────────

export interface JointResult {
  year: TaxYear;
  /** 두 사람 종부세 합계(농어촌특별세 포함) */
  comprehensiveTax: number;
}

/**
 * 부부가 1주택을 반씩 가지고 각자 종부세를 낼 때(종합부동산세법 제7조제1항제3호·제8조제1항제2호).
 * 한 사람 몫이 9억 원 이하면 과세하지 않고, 넘으면 2026년 9억, 2027년부터 거주 9억·비거주 6억을 뺍니다.
 * 나이·기간 세액공제는 없습니다. 재산세는 단독명의와 같아 넣지 않습니다. 설명글 예시용(계산기 화면에는 없음).
 */
export function calcJointYears(housePrice: number, residing: boolean, years: number[] = TABLE_YEARS): JointResult[] {
  const input: HoldingInput = { houseCount: 1, totalPrice: housePrice, residing, residingPrice: 0, adjusted: false, age: 0, holdingYears: 0, residenceYears: 0 };
  const share = housePrice / 2;
  const ratio = propertyRatio(housePrice, true);
  const propBase = Math.floor(housePrice * ratio);
  const standard = progressive(propBase, PROPERTY_STANDARD);
  const propMain = floor10(progressive(propBase, housePrice <= 9 * EOK ? PROPERTY_SPECIAL : PROPERTY_STANDARD)) / 2;
  let prevCapBase = 0;
  return years.map((year) => {
    const deduction = year <= CURRENT_LAW_LAST_YEAR || residing ? 9 * EOK : 6 * EOK;
    const base = share <= REFORM.multiThreshold ? 0 : Math.floor((share - deduction) * fairRatioFor(year, input).ratio);
    const gross = progressive(base, bracketsFor(year, input, base).brackets);
    const credit = standard > 0 ? propMain * Math.min(1, (base * ratio * 0.004) / (standard / 2)) : 0;
    let tax = floor10(Math.max(0, gross - credit));
    if (prevCapBase > 0) tax = floor10(Math.max(0, Math.min(tax, prevCapBase * REFORM.burdenCap - propMain)));
    prevCapBase = propMain + tax;
    return { year, comprehensiveTax: (tax + floor10(tax * 0.2)) * 2 };
  });
}
