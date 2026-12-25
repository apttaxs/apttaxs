/**
 * 양도소득세 간편 계산(계산식 표용).
 * 세액 계산은 기존 양도세 엔진(api/mock/engine.ts = 백엔드 Python 엔진 포팅)을 그대로 쓰고,
 * 여기서는 간단한 입력(연 단위 기간)을 엔진 요청으로 바꾸고 표에 필요한 값(세율·누진공제 등)을 뽑아냅니다.
 *
 * 비교 열: 올해(현행) / 내년 / 2년 뒤 / 3년 뒤에 팔 때 — 가격은 그대로, 보유(살고 있으면 거주도)만 늘어난다고 가정합니다.
 * 2027년 이후 양도분에는 2026 세제개편안(2026.12.2 국회 통과)을 적용합니다.
 *  - 2027~: 10년 이상 거주 1주택(양도가 30억 이하) 기본공제 250만 → 2,500만
 *  - 2028: 장기보유특별공제 → 장기거주 중심. 1주택 보유 연 2%(최대 20%) + 거주 연 6%(최대 60%), 그 외 주택 보유 연 1%(최대 15%)·거주 연 2%(최대 30%) 중 큰 쪽. 공제 한도 20억
 *  - 2029~: 1주택 거주 연 8%(최대 80%), 그 외 주택 거주 연 2%(최대 30%). 공제 한도 10억
 *  - 조정지역 다주택 중과(단계): 2027 +5/+10%p, 2028 +10/+15%p, 2029~ +20/+30%p (2주택/3주택 이상). 한시 배제 선택은 2026년 열에만 적용
 *  - 2026.5.10~12.31 양도분도 2027년 이후 신고하면 +5/+10%p(부칙 제14조제2항). 2026년 열은 이 기준(2년 이상 보유)
 */
import { addYears, calculate, fullYearsMonths, SURCHARGE_2026, type CalcOptions } from '../../../api/mock/engine';
import { RULE_SETS } from '../../../api/mock/data';
import type { CalculationRequest, CalculationResult, ExemptionType } from '../../../api/types';
import { TABLE_YEARS } from '../types';

export type HouseCount = 1 | 2 | 3;

export interface TransferInput {
  houseCount: HouseCount;
  transferPrice: number;
  acquisitionPrice: number;
  /** 취득세·중개수수료·수리비 등 합계 */
  expenses: number;
  holdingYears: number;
  residenceYears: number;
  /** 지금도 그 집에 살고 있음 → 더 보유하는 동안 거주기간도 늘어남 */
  livingNow: boolean;
  /** 1주택: 취득 당시 조정대상지역(2017.8.3 이후 취득이면 2년 거주 요건) */
  regulatedAtAcquisition: boolean;
  /** 다주택: 양도 당시 조정대상지역(중과 대상 여부) */
  regulatedAtTransfer: boolean;
  /** 다주택 중과 한시 배제를 적용할지(2026.5.9까지 양도) */
  surchargeSuspended: boolean;
  /** 2채: 이사 때문에 잠시 2채(일시적 2주택) */
  temporaryTwo: boolean;
  /** 일시적 2주택: 새 집을 산 지 몇 년(만 년) */
  newHouseYears: number;
  /** 내 지분(%) — 공동명의면 50 */
  ownershipRatio: number;
}

export const TRANSFER_DEFAULTS: TransferInput = {
  houseCount: 1,
  transferPrice: 0,
  acquisitionPrice: 0,
  expenses: 0,
  holdingYears: 0,
  residenceYears: 0,
  livingNow: false,
  regulatedAtAcquisition: false,
  regulatedAtTransfer: false,
  surchargeSuspended: false,
  temporaryTwo: false,
  newHouseYears: 0,
  ownershipRatio: 100,
};

/** 저장된 계산(이력의 "다시 계산") → 간편 입력 */
export function fromRequest(r: CalculationRequest): TransferInput {
  const [holdingYears] = fullYearsMonths(r.acquisition_date, r.transfer_date);
  const e = r.expenses;
  const temp = r.house_count === 2 && r.is_temporary_two_house && !!r.new_house_acquisition_date;
  return {
    houseCount: Math.min(3, Math.max(1, r.house_count)) as HouseCount,
    transferPrice: r.transfer_price,
    acquisitionPrice: r.acquisition_price,
    expenses: e.acquisition_tax + e.brokerage_fee + e.legal_fee + e.capital_expenditure + e.other,
    holdingYears,
    residenceYears: Math.min(holdingYears, Math.floor(r.residence_months / 12)),
    livingNow: false,
    regulatedAtAcquisition: r.is_regulated_at_acquisition,
    regulatedAtTransfer: r.is_regulated_at_transfer,
    surchargeSuspended: r.surcharge_excluded,
    temporaryTwo: temp,
    newHouseYears: temp ? fullYearsMonths(r.new_house_acquisition_date!, r.transfer_date)[0] : 0,
    ownershipRatio: r.ownership_ratio,
  };
}

export type RateKind = 'none' | 'basic' | 'surcharge' | 'short';

export interface TransferResult {
  /** 지금부터 더 보유하는 햇수(0~3) */
  extraYears: number;
  /** 양도 연도 */
  year: number;
  /** 2026 세제개편안 적용 연도인지 */
  proposal: boolean;
  holdingYears: number;
  residenceYears: number;
  input: TransferInput;
  /** 엔진 원본 결과 */
  raw: CalculationResult;
  gain: number;
  exemption: ExemptionType;
  exemptionText: string;
  exemptionNote: string;
  /** 고가주택 과세 비율((양도가−12억)/양도가), 해당 없으면 0 */
  highPriceRatio: number;
  /** 지분 반영 전 과세 대상 차익 */
  beforeOwnership: number;
  taxableGain: number;
  ltcg: number;
  ltcgRate: number;
  ltcgNote: string;
  /** 보유·거주 기간별 공제율 내역 */
  ltcgParts: LtcgBreakdown;
  /** 장특공제 한도(내 지분 기준). 한도 없으면 null */
  ltcgCap: number | null;
  /** 한도에 걸려 덜 공제된 금액 */
  ltcgCut: number;
  basic: number;
  taxBase: number;
  rateKind: RateKind;
  /** 적용 세율(중과 포함) */
  rate: number;
  rateNote: string;
  /** 과세표준이 걸린 기본세율 구간 [하한, 상한(null=끝)] — 세율 없으면 null */
  bracket: [number, number | null] | null;
  /** 누진공제(단기세율이면 0) */
  progDeduction: number;
  tax: number;
  local: number;
  total: number;
}

const RS = RULE_SETS[0];
const S = RS.settings;
export const HIGH_PRICE = S.HIGH_PRICE_THRESHOLD;
const SURCHARGE_ADD: Record<2 | 3, number> = { 2: 0.2, 3: 0.3 };

const todayIso = () => new Date().toISOString().slice(0, 10);

function bracketOf(taxBase: number) {
  return RS.brackets.find(([lo, hi]) => lo < taxBase && (hi === null || taxBase <= hi)) ?? RS.brackets[0];
}

/** 간단 입력 → 엔진 요청. 양도일 = 오늘 + extra년, 취득일 = 오늘 − 보유기간 */
export function toRequest(v: TransferInput, extra: number, today = todayIso()): CalculationRequest {
  const holding = Math.max(0, v.holdingYears + extra);
  const residence = Math.max(0, Math.min(holding, v.residenceYears + (v.livingNow ? extra : 0)));
  const multi = v.houseCount > 1;
  return {
    asset_type: 'HOUSE',
    acquisition_cause: 'PURCHASE',
    acquisition_date: addYears(today, -v.holdingYears),
    transfer_date: addYears(today, extra),
    decedent_acquisition_date: null,
    acquisition_price: v.acquisitionPrice,
    transfer_price: v.transferPrice,
    expenses: { acquisition_tax: 0, brokerage_fee: 0, legal_fee: 0, capital_expenditure: 0, other: v.expenses },
    ownership_ratio: v.ownershipRatio,
    house_count: v.houseCount,
    is_regulated_at_acquisition: !multi && v.regulatedAtAcquisition,
    is_regulated_at_transfer: multi && v.regulatedAtTransfer,
    residence_months: residence * 12,
    is_temporary_two_house: v.houseCount === 2 && v.temporaryTwo,
    new_house_acquisition_date: v.houseCount === 2 && v.temporaryTwo ? addYears(today, -v.newHouseYears) : null,
    // 한시 배제는 현행(2026) 양도분에만 — 2027년부터는 개편안 단계 중과
    surcharge_excluded: multi && v.surchargeSuspended && Number(addYears(today, extra).slice(0, 4)) < REFORM.FROM_YEAR,
    is_non_business_land: false,
    is_unregistered: false,
    remaining_basic_deduction: S.BASIC_DEDUCTION,
  };
}

function exemptionInfo(v: TransferInput, holding: number, residence: number, ex: ExemptionType): [string, string] {
  const who = v.houseCount === 2 ? '일시적 2주택' : '1세대 1주택';
  if (ex === 'ONE_HOUSE_FULL') return ['전액 비과세', `${who} · 12억 이하`];
  if (ex === 'ONE_HOUSE_HIGH_PRICE') return ['12억 초과분만 과세', `${who} · 12억 초과`];
  if (v.houseCount === 2 && v.temporaryTwo) {
    if (v.newHouseYears + (holding - v.holdingYears) > S.TEMP_TWO_HOUSE_DISPOSAL_YEARS) return ['해당 없음', `새 집 산 지 ${S.TEMP_TWO_HOUSE_DISPOSAL_YEARS}년 넘음`];
    if (holding < S.ONE_HOUSE_MIN_HOLDING_YEARS) return ['해당 없음', `보유 ${S.ONE_HOUSE_MIN_HOLDING_YEARS}년 미만`];
    if (v.holdingYears - v.newHouseYears < S.TEMP_TWO_HOUSE_MIN_GAP_YEARS) return ['해당 없음', '1년 안에 새 집을 삼'];
    return ['해당 없음', '일시적 2주택 요건 안 됨'];
  }
  if (v.houseCount > 1) return ['해당 없음', '다주택'];
  if (holding < S.ONE_HOUSE_MIN_HOLDING_YEARS) return ['해당 없음', `보유 ${S.ONE_HOUSE_MIN_HOLDING_YEARS}년 미만`];
  if (v.regulatedAtAcquisition && residence < S.ONE_HOUSE_MIN_RESIDENCE_YEARS) return ['해당 없음', `거주 ${S.ONE_HOUSE_MIN_RESIDENCE_YEARS}년 미만`];
  return ['해당 없음', ''];
}

/** 개편안 숫자 */
export const REFORM = {
  /** 이 연도부터 개편안을 적용(그 전은 현행) */
  FROM_YEAR: 2027,
  /** 장기 거주 1주택 기본공제 확대 */
  LONG_RESIDENCE_BASIC: { from: 2027, minResidence: 10, maxPrice: 3_000_000_000, amount: 25_000_000 },
  /** 장특공제 개편 시작 연도 */
  LTCG_FROM: 2028,
  LTCG_CAP: { 2028: 2_000_000_000, 2029: 1_000_000_000 } as Record<number, number>,
  /** 다주택 중과 가산세율 단계(2029년 이후는 2029와 같음) */
  SURCHARGE: { 2027: { 2: 0.05, 3: 0.1 }, 2028: { 2: 0.1, 3: 0.15 }, 2029: { 2: 0.2, 3: 0.3 } } as Record<number, Record<2 | 3, number>>,
};

/** 그 해 다주택 중과 가산세율. 2026년은 5.10 이후 팔아 2027년에 신고하는 기준(2년 미만 보유는 원래 +20/+30%p) */
export function surchargeAddFor(year: number, houseCount: 2 | 3, holdingYears: number): number {
  if (year === 2026 && holdingYears >= SURCHARGE_2026.minHoldingYears) return SURCHARGE_2026.add[houseCount === 2 ? 'MULTI_HOUSE_2' : 'MULTI_HOUSE_3'];
  if (year < REFORM.FROM_YEAR) return SURCHARGE_ADD[houseCount];
  return REFORM.SURCHARGE[Math.min(year, 2029)][houseCount];
}

export const isTransferProposalYear = (year: number) => year >= REFORM.FROM_YEAR;

const yearOf = (iso: string) => Number(iso.slice(0, 4));

/** 공제율 한 부분(보유 또는 거주): 기간 × 1년당 % (최대 %) */
export interface LtcgPart {
  years: number;
  perYear: number;
  /** 이 기간 이상이어야 공제 */
  minYears: number;
  max: number;
  percent: number;
}

/** 내 보유·거주 기간에 따른 장기보유특별공제율 내역 */
export interface LtcgBreakdown {
  /** null = 이 연도 규칙에 보유 공제가 없음 */
  hold: LtcgPart | null;
  /** null = 이 연도 규칙에 거주 공제가 없음 */
  res: LtcgPart | null;
  /** 'sum' 보유+거주 합산(최대 80%) / 'max' 둘 중 큰 쪽 */
  combine: 'sum' | 'max';
  percent: number;
  /** 어떤 공제표인지 */
  rule: string;
  /** 공제가 아예 안 되는 사유(보유 3년 미만·중과 등) */
  excluded: string;
}

const part = (years: number, perYear: number, max: number, minYears: number): LtcgPart => ({
  years,
  perYear,
  minYears,
  max,
  percent: years >= minYears ? Math.min(years * perYear, max) : 0,
});

/**
 * 공제율 규칙(현행·2026 세제개편안). oneHouse = 1세대 1주택 공제표 대상(12억 초과 비과세 주택 + 2년 이상 거주).
 * 현행 1주택: 보유 4%(3년~, 최대 40%) + 거주 4%(2년~, 최대 40%) / 그 외: 보유 2%(3년~, 최대 30%)
 * 2028: 1주택 보유 2%(최대 20%) + 거주 6%(최대 60%) / 그 외: 보유 1%(최대 15%)·거주 2%(최대 30%) 중 큰 쪽
 * 2029~: 1주택 거주 8%(최대 80%) / 그 외: 거주 2%(최대 30%)
 */
export function ltcgRule(v: TransferInput, year: number, h: number, r: number, oneHouse: boolean): LtcgBreakdown {
  const mk = (hold: LtcgPart | null, res: LtcgPart | null, combine: 'sum' | 'max', rule: string): LtcgBreakdown => {
    const hp = hold?.percent ?? 0;
    const rp = res?.percent ?? 0;
    return { hold, res, combine, rule, excluded: '', percent: combine === 'sum' ? Math.min(80, hp + rp) : Math.max(hp, rp) };
  };
  if (year < REFORM.LTCG_FROM) {
    return oneHouse ? mk(part(h, 4, 40, 3), part(r, 4, 40, 2), 'sum', '1주택 표(보유+거주)') : mk(part(h, 2, 30, 3), null, 'sum', '일반 표(보유)');
  }
  if (year === 2028) {
    if (oneHouse) return mk(part(h, 2, 20, 3), part(r, 6, 60, 2), 'sum', '1주택 표(보유+거주)');
    if (v.houseCount > 1 && v.regulatedAtTransfer) return { ...mk(null, null, 'sum', ''), excluded: '조정지역 다주택은 공제 배제' };
    return mk(part(h, 1, 15, 3), part(r, 2, 30, 2), 'max', '일반 표(보유·거주 중 큰 쪽)');
  }
  if (oneHouse) return mk(null, part(r, 8, 80, 2), 'sum', '1주택 표(거주만)');
  if (v.houseCount > 1 && v.regulatedAtTransfer) return { ...mk(null, null, 'sum', ''), excluded: '조정지역 다주택은 공제 배제' };
  return mk(null, part(r, 2, 30, 2), 'sum', '일반 표(거주만)');
}

/** 2028년 이후 양도분은 엔진의 공제율을 개편안 규칙으로 바꿈 */
function reformLtcg(v: TransferInput, year: number): CalcOptions['ltcg'] {
  return ({ holdingYears, residenceYears, oneHouse }) => {
    const b = ltcgRule(v, year, holdingYears, residenceYears, oneHouse);
    return { percent: b.excluded ? 0 : b.percent, note: b.excluded || b.rule };
  };
}

function reformOptions(v: TransferInput, year: number, holding: number, residence: number, highPrice: boolean): CalcOptions {
  if (year < 2026) return {};
  const o: CalcOptions = { surchargeAdd: { MULTI_HOUSE_2: surchargeAddFor(year, 2, holding), MULTI_HOUSE_3: surchargeAddFor(year, 3, holding) } };
  const b = REFORM.LONG_RESIDENCE_BASIC;
  if (highPrice && year >= b.from && residence >= b.minResidence && v.transferPrice <= b.maxPrice) o.basicDeduction = b.amount;
  if (year >= REFORM.LTCG_FROM) {
    o.ltcg = reformLtcg(v, year);
    o.ltcgCap = REFORM.LTCG_CAP[Math.min(year, 2029)];
  }
  return o;
}

export function calcTransfer(v: TransferInput, extra = 0, today = todayIso()): TransferResult {
  const req = toRequest(v, extra, today);
  const year = yearOf(req.transfer_date);
  const held = Math.max(0, v.holdingYears + extra);
  let raw = calculate(req, RS, reformOptions(v, year, held, 0, false));
  if (raw.summary.exemption_type === 'ONE_HOUSE_HIGH_PRICE')
    raw = calculate(req, RS, reformOptions(v, year, held, raw.periods.residence_years, true));
  const reformNote = year >= REFORM.LTCG_FROM;
  const s = raw.summary;
  const holding = raw.periods.holding_years;
  const residence = raw.periods.residence_years;
  const [exemptionText, exemptionNote] = s.transfer_gain <= 0 ? ['—', '양도차익 없음'] : exemptionInfo(v, holding, residence, s.exemption_type);

  let rateKind: RateKind = 'none';
  let rate = 0;
  let progDeduction = 0;
  let rateNote = '';
  let bracket: [number, number | null] | null = null;
  if (s.tax_base > 0 && s.applied_rate_type) {
    const [lo, hi, r, pd] = bracketOf(s.tax_base);
    bracket = [lo, hi];
    const basicRate = Number(r);
    if (s.applied_rate_type === 'SHORT_TERM') {
      rateKind = 'short';
      rate = holding < 1 ? 0.7 : 0.6;
      rateNote = `단기보유(${holding < 1 ? '1년 미만' : '2년 미만'}) 단일세율`;
    } else if (s.applied_rate_type === 'PROGRESSIVE_SURCHARGE') {
      rateKind = 'surcharge';
      const add = surchargeAddFor(year, v.houseCount as 2 | 3, holding);
      rate = basicRate + add;
      progDeduction = pd;
      rateNote = `기본 ${Math.round(basicRate * 100)}% + 중과 ${Math.round(add * 100)}%p`;
    } else {
      rateKind = 'basic';
      rate = basicRate;
      progDeduction = pd;
      rateNote = '기본세율(누진)';
    }
    if (raw.rate_comparison.length > 1) rateNote += ' · 단기세율과 비교해 큰 쪽';
  }

  const ltcgNote = (raw.steps.find((x) => x.code === 'LTCG_DEDUCTION')?.note ?? '').replace(/ · 한도 .*적용$/, '');
  const oneHouse = s.exemption_type === 'ONE_HOUSE_HIGH_PRICE' && residence >= S.ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS;
  const parts = ltcgRule(v, year, holding, residence, oneHouse);
  const excludedNote = holding < S.LTCG_MIN_HOLDING_YEARS ? `보유 ${S.LTCG_MIN_HOLDING_YEARS}년 미만 — 공제 없음` : ltcgNote.includes('중과') ? '다주택 중과로 공제 배제' : parts.excluded;
  const ltcgParts: LtcgBreakdown = excludedNote ? { ...parts, percent: 0, excluded: excludedNote } : parts;
  const capBase = year >= REFORM.LTCG_FROM ? REFORM.LTCG_CAP[Math.min(year, 2029)] : null;
  const ltcgCap = capBase === null ? null : Math.floor((capBase * v.ownershipRatio) / 100);
  const bp = Math.round(Number(s.ltcg_deduction_rate) * 10000);
  const ltcgCut = Math.max(0, Math.floor((s.taxable_gain * bp) / 10000) - s.ltcg_deduction);
  return {
    extraYears: extra,
    year,
    proposal: isTransferProposalYear(year),
    holdingYears: holding,
    residenceYears: residence,
    input: v,
    raw,
    gain: s.transfer_gain,
    exemption: s.exemption_type,
    exemptionText,
    exemptionNote,
    highPriceRatio: s.exemption_type === 'ONE_HOUSE_HIGH_PRICE' ? (v.transferPrice - HIGH_PRICE) / v.transferPrice : 0,
    beforeOwnership: s.exemption_type === 'ONE_HOUSE_HIGH_PRICE' ? Math.floor((s.transfer_gain * (v.transferPrice - HIGH_PRICE)) / v.transferPrice) : s.transfer_gain,
    taxableGain: s.taxable_gain,
    ltcg: s.ltcg_deduction,
    ltcgRate: Number(s.ltcg_deduction_rate), // "0.80" = 80%
    ltcgNote: reformNote && !ltcgNote.includes('미만이라') && !ltcgNote.includes('중과') ? ltcgNote : ltcgNote.startsWith('1세대1주택') ? '1주택 표(보유+거주)' : ltcgNote.startsWith('일반') ? '일반 표(보유)' : shortLtcgNote(ltcgNote),
    ltcgParts,
    ltcgCap,
    ltcgCut,
    basic: s.basic_deduction,
    taxBase: s.tax_base,
    rateKind,
    rate,
    rateNote,
    bracket,
    progDeduction,
    tax: s.capital_gains_tax,
    local: s.local_income_tax,
    total: s.total_tax,
  };
}

function shortLtcgNote(note: string): string {
  if (note.includes('중과')) return '중과로 공제 배제';
  if (note.includes('3년 미만')) return '보유 3년 미만';
  return '';
}

/** TABLE_YEARS(2026 · 2027 · 2028 · 2029)에 팔 때. 입력한 보유·거주 기간은 오늘 기준이라 연도 차이만큼 더하거나 뺍니다. */
export function calcTransferYears(v: TransferInput, today = todayIso(), years: number[] = TABLE_YEARS): TransferResult[] {
  const now = Number(today.slice(0, 4));
  return years.map((y) => calcTransfer(v, y - now, today));
}
