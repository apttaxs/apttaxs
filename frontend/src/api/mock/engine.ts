/**
 * 목업 계산 엔진 — backend/app/services/tax/engine.py 를 그대로 옮긴 것입니다.
 * 실제 서비스에서는 프론트가 세액을 계산하지 않습니다(front.md §1.1).
 * 백엔드 API가 완성되기 전 UI 확인용이며, 백엔드와 같은 테스트 케이스(TC-01~15)로 검증합니다.
 *
 * 금액은 정수(원), 비율은 1/10000 단위 BigInt로 계산해서 부동소수점 오차와 2^53 초과를 피합니다.
 */
import type {
  AssetType,
  CalcStep,
  CalculationRequest,
  CalculationResult,
  ExemptionType,
  RateCandidate,
  RateType,
} from '../types';
import type { MockRuleSet } from './data';

export const ENGINE_VERSION = '1.0.0';
export const DISCLAIMER = '본 계산 결과는 참고용이며 실제 세액과 다를 수 있습니다. 정확한 신고는 세무 전문가와 상담하세요.';
export const SUSPENDED_WARNING = '다주택자 중과 한시 배제 기간이라 기본세율을 적용했습니다.';
export const LOSS_WARNING = '양도차손이 발생했습니다.';

// ── 비율(1/10000 단위) ─────────────────────────────────────────
type Rate = bigint;
const SCALE = 10000n;
const ZERO: Rate = 0n;

function rate(s: string): Rate {
  const [i, f = ''] = s.split('.');
  return BigInt(i || '0') * SCALE + BigInt((f + '0000').slice(0, 4));
}
function rateStr2(r: Rate): string {
  return (Number(r) / 10000).toFixed(2);
}
function pct(r: Rate): string {
  return `${Number(r) / 100}%`;
}
function mulRate(amount: number, r: Rate): number {
  return Number((BigInt(amount) * r) / SCALE);
}
function mulRatio(amount: number, num: number | bigint, den: number | bigint): number {
  return Number((BigInt(amount) * BigInt(num)) / BigInt(den));
}
const won = (n: number) => n.toLocaleString('ko-KR');

// ── 날짜 ────────────────────────────────────────────────────────
type Ymd = [number, number, number];
const ymd = (iso: string): Ymd => iso.split('-').map(Number) as Ymd;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** relativedelta 기준 (만 년, 만 개월) */
export function fullYearsMonths(start: string, end: string): [number, number] {
  if (cmp(end, start) <= 0) return [0, 0];
  const [sy, sm, sd] = ymd(start);
  const [ey, em, ed] = ymd(end);
  let months = (ey - sy) * 12 + (em - sm);
  // 시작일이 그 달 말일보다 크면(예: 1/31 → 2/28) 말일로 보정한 뒤 비교
  const anchorDay = Math.min(sd, lastDay(ey, em));
  if (ed < anchorDay) months -= 1;
  return [Math.floor(months / 12), months];
}

export function addYears(date: string, years: number): string {
  const [y, m, d] = ymd(date);
  const ny = y + years;
  return iso(ny, m, Math.min(d, lastDay(ny, m)));
}

export function filingDeadline(transfer: string): string {
  const [y, m] = ymd(transfer);
  const t = m + 2;
  const ny = y + Math.floor((t - 1) / 12);
  const nm = ((t - 1) % 12) + 1;
  return iso(ny, nm, lastDay(ny, nm));
}

function percentOf(part: number, whole: number): string {
  if (whole <= 0) return '0.00';
  const v = (part * 100) / whole;
  return (Math.round(v * 100 + Number.EPSILON) / 100).toFixed(2);
}

const GROUP: Record<AssetType, 'HOUSING' | 'PRESALE_RIGHT' | 'GENERAL'> = {
  HOUSE: 'HOUSING',
  OCCUPANCY_RIGHT: 'HOUSING',
  PRESALE_RIGHT: 'PRESALE_RIGHT',
  LAND: 'GENERAL',
  BUILDING: 'GENERAL',
};

const inRange = (v: number, min: number, max: number | null) => min <= v && (max === null || v < max);
const lookup = (rows: [number, number | null, string][], years: number): Rate => {
  const row = rows.find(([lo, hi]) => inRange(years, lo, hi));
  return row ? rate(row[2]) : ZERO;
};

type Surcharge = MockRuleSet['surcharges'][number];
const isSuspended = (s: Surcharge, on: string) =>
  (s.suspended_from !== null || s.suspended_to !== null) &&
  (s.suspended_from === null || cmp(s.suspended_from, on) <= 0) &&
  (s.suspended_to === null || cmp(on, s.suspended_to) <= 0);

// ── 계산 ────────────────────────────────────────────────────────
/**
 * 간편 계산기(연도별 비교)용 선택 옵션 — 아직 시행되지 않은 개편안을 시험 적용할 때만 씁니다.
 * 백엔드 Python 엔진에는 없는 기능입니다.
 */
export interface CalcOptions {
  /** 장기보유특별공제율(%)을 직접 정함. oneHouse = 1세대1주택 공제표(표2) 대상 여부 */
  ltcg?: (c: { holdingYears: number; residenceYears: number; oneHouse: boolean }) => { percent: number; note: string };
  /** 장기보유특별공제 금액 한도(1인 기준, 지분만큼 안분) */
  ltcgCap?: number | null;
  /** 기본공제 금액을 바꿈(예: 장기 거주 1주택 확대) */
  basicDeduction?: number;
  /** 다주택 중과 가산세율을 바꿈(예: 개편안 단계 중과). 지정하면 한시 배제 기간은 무시 */
  surchargeAdd?: Partial<Record<'MULTI_HOUSE_2' | 'MULTI_HOUSE_3', number>>;
}

/**
 * 2026.5.10~12.31 양도분 다주택 중과: 2027년 이후 신고하면 +5%p(3주택 이상 +10%p).
 * 근거: 소득세법 부칙(법률 제22151호, 2026.12.22) 제14조제2항. 대상 주택은 보유기간 등을 고려해 시행령으로 정함 → 2년 이상 보유로 봄.
 */
export const SURCHARGE_2026 = { from: '2026-05-10', to: '2026-12-31', minHoldingYears: 2, add: { MULTI_HOUSE_2: 0.05, MULTI_HOUSE_3: 0.1 } } as const;

/** 저장용 계산에 넘길 옵션: 위 규칙에 해당하는 양도일·보유기간이면 낮은 중과율 (calculate 자체는 백엔드 엔진과 같게 유지) */
export function surcharge2026Options(inp: CalculationRequest): CalcOptions {
  const { from, to, minHoldingYears, add } = SURCHARGE_2026;
  if (inp.transfer_date < from || inp.transfer_date > to) return {};
  return fullYearsMonths(inp.acquisition_date, inp.transfer_date)[0] >= minHoldingYears ? { surchargeAdd: add } : {};
}

export function calculate(inp: CalculationRequest, rs: MockRuleSet, opts: CalcOptions = {}): CalculationResult {
  const s = rs.settings;
  const steps: CalcStep[] = [];
  const warnings: string[] = [];
  const step = (code: string, title: string, formula: string | null, amount: number | null = null, note: string | null = null) =>
    steps.push({ code, title, formula, amount, note });

  const housing = inp.asset_type === 'HOUSE' || inp.asset_type === 'OCCUPANCY_RIGHT';
  if (housing) warnings.push('조정대상지역 여부는 사용자 입력값 기준입니다.');

  // 1. 기간
  let rateStart = inp.acquisition_date;
  if (inp.acquisition_cause === 'INHERITANCE') {
    if (!inp.decedent_acquisition_date) {
      warnings.push('피상속인 취득일이 없어 상속개시일(취득일)부터 세율 판정용 보유기간을 계산했습니다.');
    } else rateStart = inp.decedent_acquisition_date;
  }
  const [holdingYears, holdingMonths] = fullYearsMonths(inp.acquisition_date, inp.transfer_date);
  const [, rateMonths] = fullYearsMonths(rateStart, inp.transfer_date);
  const residenceYears = Math.floor(inp.residence_months / 12);
  let periodNote = `보유 ${holdingYears}년(${holdingMonths}개월), 거주 ${residenceYears}년`;
  if (rateMonths !== holdingMonths) periodNote += `, 세율 판정용 보유 ${rateMonths}개월(피상속인 취득일 ${rateStart}부터)`;
  step('PERIODS', '기간 계산', `취득일 ${inp.acquisition_date} ~ 양도일 ${inp.transfer_date}`, null, periodNote);

  // 2. 필요경비
  const e = inp.expenses;
  const expenses = e.acquisition_tax + e.brokerage_fee + e.legal_fee + e.capital_expenditure + e.other;
  step(
    'NECESSARY_EXPENSES',
    '필요경비 합계',
    `취득세 ${won(e.acquisition_tax)} + 중개수수료 ${won(e.brokerage_fee)} + 법무·세무 ${won(e.legal_fee)} + 자본적 지출 ${won(e.capital_expenditure)} + 기타 ${won(e.other)}`,
    expenses,
  );

  // 3. 양도차익
  const gain = inp.transfer_price - inp.acquisition_price - expenses;
  step(
    'TRANSFER_GAIN',
    '양도차익',
    `양도가액 ${won(inp.transfer_price)} − 취득가액 ${won(inp.acquisition_price)} − 필요경비 ${won(expenses)}`,
    gain,
    gain <= 0 ? '양도차손' : null,
  );

  const base = {
    calculation_id: null,
    engine_version: ENGINE_VERSION,
    rule_set: { id: rs.id, name: rs.name, effective_from: rs.effective_from },
    periods: { holding_years: holdingYears, holding_months: holdingMonths, rate_holding_months: rateMonths, residence_years: residenceYears },
    disclaimer: DISCLAIMER,
  };
  const zero = (exemption: ExemptionType): CalculationResult => ({
    ...base,
    summary: {
      is_tax_exempt: exemption === 'ONE_HOUSE_FULL',
      exemption_type: exemption,
      transfer_gain: gain,
      taxable_gain: 0,
      ltcg_deduction_rate: '0.00',
      ltcg_deduction: 0,
      transfer_income: 0,
      basic_deduction: 0,
      tax_base: 0,
      applied_rate_type: null,
      applied_rate_label: null,
      capital_gains_tax: 0,
      local_income_tax: 0,
      total_tax: 0,
      effective_tax_rate: percentOf(0, gain),
      filing_deadline: filingDeadline(inp.transfer_date),
    },
    steps,
    rate_comparison: [],
    warnings: [...new Set(warnings)],
  });

  if (gain <= 0) {
    warnings.push(LOSS_WARNING);
    return zero('NONE');
  }

  // 4. 비과세 판정 (backend.md §4.3)
  const reasons: string[] = [];
  let exemption: ExemptionType = 'NONE';
  if (inp.asset_type !== 'HOUSE') {
    reasons.push('주택이 아니므로 1세대1주택 비과세 대상이 아닙니다.');
  } else {
    if (inp.is_unregistered) reasons.push('미등기 양도는 비과세를 적용하지 않습니다.');
    if (inp.house_count === 1) {
      /* ok */
    } else if (inp.house_count === 2 && inp.is_temporary_two_house) {
      const fails: string[] = [];
      const nd = inp.new_house_acquisition_date;
      if (!nd) fails.push('일시적 2주택: 신규 주택 취득일이 없습니다.');
      else {
        if (cmp(nd, addYears(inp.acquisition_date, s.TEMP_TWO_HOUSE_MIN_GAP_YEARS)) < 0)
          fails.push(`일시적 2주택: 종전 주택 취득일부터 ${s.TEMP_TWO_HOUSE_MIN_GAP_YEARS}년이 지난 뒤 신규 주택을 취득해야 합니다(신규 주택 취득일 ${nd}).`);
        const deadline = addYears(nd, s.TEMP_TWO_HOUSE_DISPOSAL_YEARS);
        if (cmp(inp.transfer_date, deadline) > 0)
          fails.push(`일시적 2주택: 처분기한(${s.TEMP_TWO_HOUSE_DISPOSAL_YEARS}년, ${deadline})을 넘겨 양도했습니다.`);
      }
      reasons.push(...fails);
      warnings.push(...fails);
    } else reasons.push(`세대 보유 주택 수가 ${inp.house_count}채입니다.`);
    if (holdingYears < s.ONE_HOUSE_MIN_HOLDING_YEARS)
      reasons.push(`보유기간이 ${s.ONE_HOUSE_MIN_HOLDING_YEARS}년 미만입니다(보유 ${holdingYears}년).`);
    if (
      inp.is_regulated_at_acquisition &&
      cmp(inp.acquisition_date, s.RESIDENCE_REQUIREMENT_FROM) >= 0 &&
      residenceYears < s.ONE_HOUSE_MIN_RESIDENCE_YEARS
    )
      reasons.push(`조정대상지역에서 취득한 주택은 ${s.ONE_HOUSE_MIN_RESIDENCE_YEARS}년 이상 거주해야 합니다(거주 ${residenceYears}년).`);
    if (!reasons.length) exemption = inp.transfer_price > s.HIGH_PRICE_THRESHOLD ? 'ONE_HOUSE_HIGH_PRICE' : 'ONE_HOUSE_FULL';
  }
  const th = won(s.HIGH_PRICE_THRESHOLD);
  step(
    'EXEMPTION',
    '비과세 판정',
    null,
    null,
    exemption === 'ONE_HOUSE_FULL'
      ? `1세대1주택 비과세 요건 충족, 양도가액 ${th}원 이하 → 전액 비과세`
      : exemption === 'ONE_HOUSE_HIGH_PRICE'
        ? `1세대1주택 비과세 요건 충족, 양도가액 ${th}원 초과 → 초과분만 과세`
        : `비과세 대상 아님: ${reasons.join(' ')}`,
  );
  if (exemption === 'ONE_HOUSE_FULL') return zero(exemption);

  // 5. 고가주택 안분
  let taxable = gain;
  if (exemption === 'ONE_HOUSE_HIGH_PRICE') {
    taxable = mulRatio(gain, inp.transfer_price - s.HIGH_PRICE_THRESHOLD, inp.transfer_price);
    step(
      'HIGH_PRICE_ALLOCATION',
      '고가주택 안분',
      `양도차익 ${won(gain)} × (양도가액 ${won(inp.transfer_price)} − ${th}) ÷ 양도가액 ${won(inp.transfer_price)}`,
      taxable,
    );
  }

  // 6. 지분 반영
  if (inp.ownership_ratio !== 100) {
    const before = taxable;
    taxable = mulRatio(taxable, Math.round(inp.ownership_ratio * 10000), 100 * 10000);
    step('OWNERSHIP', '지분 반영', `${won(before)} × 지분율 ${inp.ownership_ratio}%`, taxable);
    warnings.push('공동명의는 명의자마다 따로 계산해야 합니다. 이 결과는 입력한 지분 1인 기준입니다.');
  }

  // 중과 판정 (§4.5-3)
  let code: Surcharge['code'] | null = null;
  if (housing && exemption === 'NONE' && !inp.surcharge_excluded) {
    if (inp.house_count === 2) code = 'MULTI_HOUSE_2';
    else if (inp.house_count >= 3) code = 'MULTI_HOUSE_3';
  } else if (inp.asset_type === 'LAND' && inp.is_non_business_land) code = 'NON_BUSINESS_LAND';
  let surcharge: Surcharge | null = rs.surcharges.find((x) => x.code === code) ?? null;
  const addOverride = code && code !== 'NON_BUSINESS_LAND' ? opts.surchargeAdd?.[code] : undefined;
  if (surcharge && addOverride !== undefined)
    surcharge = { ...surcharge, additional_rate: addOverride.toFixed(2), suspended_from: null, suspended_to: null };
  if (surcharge && surcharge.requires_regulated_area && !inp.is_regulated_at_transfer) surcharge = null;
  if (surcharge && isSuspended(surcharge, inp.transfer_date)) {
    warnings.push(code === 'NON_BUSINESS_LAND' ? '중과 한시 배제 기간이라 기본세율을 적용했습니다.' : SUSPENDED_WARNING);
    surcharge = null;
  }

  // 7. 장기보유특별공제 (§4.4)
  let ltcgRate: Rate = ZERO;
  let ltcgNote: string;
  if (holdingYears < s.LTCG_MIN_HOLDING_YEARS) ltcgNote = `보유기간 ${s.LTCG_MIN_HOLDING_YEARS}년 미만이라 공제하지 않습니다.`;
  else if (inp.is_unregistered) ltcgNote = '미등기 양도는 장기보유특별공제를 적용하지 않습니다.';
  else if (inp.asset_type === 'PRESALE_RIGHT') ltcgNote = '분양권은 장기보유특별공제 대상이 아닙니다.';
  else if (surcharge?.exclude_ltcg_deduction) ltcgNote = '다주택 중과가 적용되어 장기보유특별공제를 배제합니다.';
  else if (opts.ltcg) {
    const oneHouse = exemption === 'ONE_HOUSE_HIGH_PRICE' && residenceYears >= s.ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS;
    const o = opts.ltcg({ holdingYears, residenceYears, oneHouse });
    ltcgRate = BigInt(Math.round(o.percent * 100));
    ltcgNote = o.note;
  } else if (exemption === 'ONE_HOUSE_HIGH_PRICE' && residenceYears >= s.ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS) {
    const h = lookup(rs.ltcg_rates.ONE_HOUSE_HOLDING, holdingYears);
    let r = lookup(rs.ltcg_rates.ONE_HOUSE_RESIDENCE, residenceYears);
    if (residenceYears < 3 && holdingYears < 3) r = ZERO;
    ltcgRate = h + r > 8000n ? 8000n : h + r;
    ltcgNote = `1세대1주택 공제표: 보유 ${holdingYears}년 ${pct(h)} + 거주 ${residenceYears}년 ${pct(r)} = ${pct(ltcgRate)}`;
  } else {
    ltcgRate = lookup(rs.ltcg_rates.GENERAL, holdingYears);
    ltcgNote = `일반 공제표: 보유 ${holdingYears}년 ${pct(ltcgRate)}`;
  }
  let ltcg = mulRate(taxable, ltcgRate);
  if (opts.ltcgCap != null) {
    const cap = mulRatio(opts.ltcgCap, Math.round(inp.ownership_ratio * 100), 10000);
    if (ltcg > cap) {
      ltcg = cap;
      ltcgNote += ` · 한도 ${won(cap)}원 적용`;
    }
  }
  step('LTCG_DEDUCTION', '장기보유특별공제', `${won(taxable)} × ${pct(ltcgRate)}`, ltcg, ltcgNote);
  if (inp.asset_type === 'OCCUPANCY_RIGHT' && ltcgRate > 0n)
    warnings.push(
      '조합원입주권은 관리처분계획인가 전 기간에만 장기보유특별공제를 적용해야 하지만, 1차 버전은 전체 양도차익에 일반 공제표를 적용했습니다.',
    );

  // 8~10
  const income = taxable - ltcg;
  step('TRANSFER_INCOME', '양도소득금액', `${won(taxable)} − 장기보유특별공제 ${won(ltcg)}`, income);
  const basic = inp.is_unregistered ? 0 : Math.min(opts.basicDeduction ?? inp.remaining_basic_deduction, opts.basicDeduction ?? s.BASIC_DEDUCTION, income);
  step(
    'BASIC_DEDUCTION',
    '양도소득 기본공제',
    `min(남은 기본공제 ${won(inp.remaining_basic_deduction)}, 양도소득금액 ${won(income)})`,
    basic,
    inp.is_unregistered ? '미등기 양도는 기본공제를 적용하지 않습니다.' : null,
  );
  const taxBase = income - basic;
  step('TAX_BASE', '과세표준', `${won(income)} − 기본공제 ${won(basic)}`, taxBase);

  // 11. 세율 (§4.5)
  let cands: { c: RateCandidate; summary: string }[];
  if (inp.is_unregistered) {
    const label = `미등기 세율 ${pct(rate(s.UNREGISTERED_RATE))}`;
    cands = [{ c: { rate_type: 'UNREGISTERED', label, tax: mulRate(Math.max(taxBase, 0), rate(s.UNREGISTERED_RATE)), applied: false }, summary: label }];
  } else {
    const b = rs.brackets.find(([lo, hi]) => lo < taxBase && (hi === null || taxBase <= hi)) ?? rs.brackets[0];
    const [, , bRateS, pd] = b;
    const dedNote = `누진공제 ${won(pd)}원`;
    const prog = (add: Rate) => (taxBase <= 0 ? 0 : Math.max(mulRate(taxBase, rate(bRateS) + add) - pd, 0));
    cands = [];
    if (!surcharge) {
      const label = `기본세율 ${pct(rate(bRateS))}`;
      cands.push({ c: { rate_type: 'PROGRESSIVE', label, tax: prog(ZERO), applied: false }, summary: `${label} (${dedNote})` });
    } else {
      const add = rate(surcharge.additional_rate);
      const label = `기본세율 ${pct(rate(bRateS))} + 중과 ${pct(add)}p`;
      cands.push({ c: { rate_type: 'PROGRESSIVE_SURCHARGE', label, tax: prog(add), applied: false }, summary: `${label} (${dedNote})` });
    }
    const st = rs.short_term_rates.find(([g, lo, hi]) => g === GROUP[inp.asset_type] && inRange(rateMonths, lo, hi));
    if (st) {
      const label = `단기보유 세율 ${pct(rate(st[3]))}`;
      cands.push({ c: { rate_type: 'SHORT_TERM', label, tax: mulRate(Math.max(taxBase, 0), rate(st[3])), applied: false }, summary: label });
    }
  }
  let best = 0;
  cands.forEach((x, i) => {
    if (x.c.tax > cands[best].c.tax) best = i;
  });
  const comparison = cands.map((x, i) => ({ ...x.c, applied: i === best }));
  const chosen = cands[best];
  const tax = chosen.c.tax;
  step(
    'RATE_DECISION',
    '세율 판정·산출세액',
    `과세표준 ${won(taxBase)} × ${chosen.summary}`,
    tax,
    comparison.length > 1
      ? '비교과세(큰 세액 적용): ' + comparison.map((c) => `${c.label} ${won(c.tax)}원${c.applied ? ' ✔' : ''}`).join(' / ')
      : null,
  );

  const local = mulRate(tax, rate(s.LOCAL_TAX_RATE));
  step('LOCAL_TAX', '지방소득세', `산출세액 ${won(tax)} × ${pct(rate(s.LOCAL_TAX_RATE))}`, local);
  const total = tax + local;
  step('TOTAL', '총 납부세액', `양도소득세 ${won(tax)} + 지방소득세 ${won(local)}`, total);

  return {
    ...base,
    summary: {
      is_tax_exempt: false,
      exemption_type: exemption,
      transfer_gain: gain,
      taxable_gain: taxable,
      ltcg_deduction_rate: rateStr2(ltcgRate),
      ltcg_deduction: ltcg,
      transfer_income: income,
      basic_deduction: basic,
      tax_base: taxBase,
      applied_rate_type: chosen.c.rate_type as RateType,
      applied_rate_label: chosen.summary,
      capital_gains_tax: tax,
      local_income_tax: local,
      total_tax: total,
      effective_tax_rate: percentOf(total, gain),
      filing_deadline: filingDeadline(inp.transfer_date),
    },
    steps,
    rate_comparison: comparison,
    warnings: [...new Set(warnings)],
  };
}
