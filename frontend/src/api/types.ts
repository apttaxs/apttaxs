/**
 * API 타입 — backend/app/schemas/calculation.py 와 1:1로 대응합니다.
 * 백엔드 API가 완성되면 `npm run gen:api`로 schema.d.ts를 생성해서 이 파일을 대체하세요 (front.md §1).
 */

export type AssetType = 'HOUSE' | 'OCCUPANCY_RIGHT' | 'PRESALE_RIGHT' | 'LAND' | 'BUILDING';
export type AcquisitionCause = 'PURCHASE' | 'NEW_BUILD' | 'INHERITANCE' | 'GIFT';
export type ExemptionType = 'NONE' | 'ONE_HOUSE_FULL' | 'ONE_HOUSE_HIGH_PRICE';
export type RateType = 'PROGRESSIVE' | 'PROGRESSIVE_SURCHARGE' | 'SHORT_TERM' | 'UNREGISTERED';

export interface Expenses {
  acquisition_tax: number;
  brokerage_fee: number;
  legal_fee: number;
  capital_expenditure: number;
  other: number;
}

export interface CalculationRequest {
  asset_type: AssetType;
  acquisition_cause: AcquisitionCause;
  acquisition_date: string;
  transfer_date: string;
  decedent_acquisition_date: string | null;
  acquisition_price: number;
  transfer_price: number;
  expenses: Expenses;
  ownership_ratio: number;
  house_count: number;
  is_regulated_at_acquisition: boolean;
  is_regulated_at_transfer: boolean;
  residence_months: number;
  is_temporary_two_house: boolean;
  new_house_acquisition_date: string | null;
  surcharge_excluded: boolean;
  is_non_business_land: boolean;
  is_unregistered: boolean;
  remaining_basic_deduction: number;
}

export interface SaveCalculationRequest {
  title: string | null;
  memo: string | null;
  input: CalculationRequest;
}

export interface RuleSetRef {
  id: number;
  name: string;
  effective_from: string;
}

export interface Summary {
  is_tax_exempt: boolean;
  exemption_type: ExemptionType;
  transfer_gain: number;
  taxable_gain: number;
  ltcg_deduction_rate: string;
  ltcg_deduction: number;
  transfer_income: number;
  basic_deduction: number;
  tax_base: number;
  applied_rate_type: RateType | null;
  applied_rate_label: string | null;
  capital_gains_tax: number;
  local_income_tax: number;
  total_tax: number;
  effective_tax_rate: string;
  filing_deadline: string;
}

export interface Periods {
  holding_years: number;
  holding_months: number;
  rate_holding_months: number;
  residence_years: number;
}

export interface CalcStep {
  code: string;
  title: string;
  formula: string | null;
  amount: number | null;
  note: string | null;
}

export interface RateCandidate {
  rate_type: RateType;
  label: string;
  tax: number;
  applied: boolean;
}

export interface CalculationResult {
  calculation_id: number | null;
  engine_version: string;
  rule_set: RuleSetRef;
  summary: Summary;
  periods: Periods;
  steps: CalcStep[];
  rate_comparison: RateCandidate[];
  warnings: string[];
  disclaimer: string;
}

export interface CalculationListItem {
  id: number;
  title: string;
  asset_type: AssetType;
  acquisition_date: string;
  transfer_date: string;
  transfer_price: number;
  is_tax_exempt: boolean;
  total_tax: number;
  created_at: string;
}

export interface CalculationPage {
  items: CalculationListItem[];
  page: number;
  size: number;
  total: number;
}

export interface CalculationDetail {
  id: number;
  title: string;
  memo: string | null;
  created_at: string;
  updated_at: string;
  input: CalculationRequest;
  result: CalculationResult;
}

export interface CalculationPatch {
  title?: string;
  memo?: string | null;
}

export interface CalculationListParams {
  page?: number;
  size?: number;
  asset_type?: AssetType;
  q?: string;
}

// ── 세율 안내 (backend.md §3.5) ─────────────────────────────────
export interface TaxRulesResponse {
  rule_set: { id: number; name: string; effective_from: string; effective_to: string | null; source_url?: string | null };
  brackets: { lower_bound: number; upper_bound: number | null; rate: string; progressive_deduction: number }[];
  short_term_rates: { asset_group: 'HOUSING' | 'PRESALE_RIGHT' | 'GENERAL'; min_months: number; max_months: number | null; rate: string }[];
  surcharges: {
    code: 'MULTI_HOUSE_2' | 'MULTI_HOUSE_3' | 'NON_BUSINESS_LAND';
    additional_rate: string;
    requires_regulated_area: boolean;
    exclude_ltcg_deduction?: boolean;
    suspended: boolean;
    suspended_from: string | null;
    suspended_to: string | null;
  }[];
  ltcg_rates: Record<'GENERAL' | 'ONE_HOUSE_HOLDING' | 'ONE_HOUSE_RESIDENCE', { min_years: number; max_years: number | null; rate: string }[]>;
  settings: Record<string, number | string | boolean>;
}

// ── 조정대상지역 (backend.md §3.6) ──────────────────────────────
export interface Region {
  sido: string;
  sigungu: string[];
}

export interface RegulatedCheckParams {
  sido: string;
  sigungu: string;
  date: string;
}

export interface RegulatedCheckResult {
  is_regulated: boolean;
  designated_date: string | null;
  released_date: string | null;
}

// ── 오류 (backend.md §3.7) ──────────────────────────────────────
export interface ApiErrorBody {
  error: { code: string; message: string; details: { field: string; message: string }[] };
}
