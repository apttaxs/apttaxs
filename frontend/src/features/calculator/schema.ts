import { z } from 'zod';

import type { AssetType, CalculationRequest } from '../../api/types';
import { MAX_AMOUNT } from '../../lib/money';
import { monthsBetween } from '../../lib/period';

/** 계산기 폼 스키마 (front.md §3.2). 백엔드 검증 V1·V6·V7·V9·V10과 같은 규칙을 1차로 검사합니다. */

const money = z.number({ invalid_type_error: '금액을 입력하세요.' }).int().min(0).max(MAX_AMOUNT, '금액이 너무 큽니다.');
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, '날짜 형식이 올바르지 않습니다.')
  .nullable();

const expensesSchema = z.object({
  acquisition_tax: money,
  brokerage_fee: money,
  legal_fee: money,
  capital_expenditure: money,
  other: money,
});

/** 화면 전용 값(요청에는 보내지 않음) */
const uiSchema = z.object({
  joint_ownership: z.boolean(),
  other_transfer_this_year: z.boolean(),
  sido: z.string(),
  sigungu: z.string(),
  regulated_acq_manual: z.boolean(),
  regulated_tr_manual: z.boolean(),
});

export const HOUSING_TYPES: AssetType[] = ['HOUSE', 'OCCUPANCY_RIGHT'];
export const isHousing = (t: AssetType) => HOUSING_TYPES.includes(t);

export const calcSchema = z
  .object({
    asset_type: z.enum(['HOUSE', 'OCCUPANCY_RIGHT', 'PRESALE_RIGHT', 'LAND', 'BUILDING']),
    acquisition_cause: z.enum(['PURCHASE', 'NEW_BUILD', 'INHERITANCE', 'GIFT']),
    acquisition_date: isoDate,
    transfer_date: isoDate,
    decedent_acquisition_date: isoDate,
    acquisition_price: money,
    transfer_price: money.refine((v) => v > 0, '양도가액을 입력하세요.'),
    expenses: expensesSchema,
    ownership_ratio: z
      .number({ invalid_type_error: '지분율을 입력하세요.' })
      .gt(0, '지분율은 0 초과 100 이하로 입력하세요.')
      .max(100, '지분율은 0 초과 100 이하로 입력하세요.'),
    house_count: z.number().int().min(1, '보유 주택 수는 1 이상이어야 합니다.').max(99),
    is_regulated_at_acquisition: z.boolean(),
    is_regulated_at_transfer: z.boolean(),
    residence_months: z.number().int().min(0),
    is_temporary_two_house: z.boolean(),
    new_house_acquisition_date: isoDate,
    surcharge_excluded: z.boolean(),
    is_non_business_land: z.boolean(),
    is_unregistered: z.boolean(),
    remaining_basic_deduction: money.max(2_500_000, '기본공제는 250만 원을 넘을 수 없습니다.'),
    ui: uiSchema,
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });

    if (!v.acquisition_date) issue(['acquisition_date'], '취득일을 입력하세요.');
    if (!v.transfer_date) issue(['transfer_date'], '양도일을 입력하세요.');

    // V1
    if (v.acquisition_date && v.transfer_date && v.transfer_date <= v.acquisition_date)
      issue(['transfer_date'], '양도일은 취득일보다 뒤여야 합니다.');

    // V6 (주택일 때만 거주기간을 입력받음)
    if (v.asset_type === 'HOUSE' && v.residence_months > 0) {
      const held = monthsBetween(v.acquisition_date, v.transfer_date);
      if (held !== null && v.residence_months > held) issue(['residence_months'], '거주기간이 보유기간보다 깁니다.');
    }

    // V7
    if (v.asset_type === 'HOUSE' && v.is_temporary_two_house) {
      if (v.house_count !== 2) issue(['house_count'], '일시적 2주택은 보유 주택 수가 2여야 합니다.');
      if (!v.new_house_acquisition_date) issue(['new_house_acquisition_date'], '신규 주택 취득일을 입력하세요.');
    }

    // V9
    if (
      v.acquisition_cause === 'INHERITANCE' &&
      v.decedent_acquisition_date &&
      v.acquisition_date &&
      v.decedent_acquisition_date > v.acquisition_date
    )
      issue(['decedent_acquisition_date'], '피상속인 취득일은 상속일보다 앞서야 합니다.');

    // V10
    if (v.is_non_business_land && v.asset_type !== 'LAND') issue(['is_non_business_land'], '비사업용 토지는 토지에만 해당합니다.');
  });

export type CalcFormValues = z.infer<typeof calcSchema>;

/** 섹션(단계)별 필드 — 단계 검증(trigger)과 서버 오류를 해당 섹션으로 보낼 때 씁니다. */
export const SECTION_FIELDS = [
  ['asset_type', 'acquisition_cause', 'is_unregistered', 'is_non_business_land'],
  ['acquisition_price', 'transfer_price', 'expenses', 'ownership_ratio'],
  [
    'acquisition_date',
    'transfer_date',
    'decedent_acquisition_date',
    'house_count',
    'is_regulated_at_acquisition',
    'is_regulated_at_transfer',
    'residence_months',
    'is_temporary_two_house',
    'new_house_acquisition_date',
    'surcharge_excluded',
    'remaining_basic_deduction',
  ],
] as const;

export function sectionOfField(field: string): number {
  const root = field.split('.')[0];
  const i = SECTION_FIELDS.findIndex((fs) => (fs as readonly string[]).includes(root));
  return i === -1 ? 0 : i;
}

/**
 * 폼 값 → API 요청. 화면에 보이지 않는 필드는 기본값으로 되돌려서 계산에 섞이지 않게 합니다 (front.md §3.2).
 */
export function toRequest(v: CalcFormValues): CalculationRequest {
  const housing = isHousing(v.asset_type);
  const house = v.asset_type === 'HOUSE';
  const tempTwo = house && v.house_count === 2 && v.is_temporary_two_house;
  return {
    asset_type: v.asset_type,
    acquisition_cause: v.acquisition_cause,
    acquisition_date: v.acquisition_date ?? '',
    transfer_date: v.transfer_date ?? '',
    decedent_acquisition_date: v.acquisition_cause === 'INHERITANCE' ? v.decedent_acquisition_date : null,
    acquisition_price: v.acquisition_price,
    transfer_price: v.transfer_price,
    expenses: { ...v.expenses },
    ownership_ratio: v.ui.joint_ownership ? v.ownership_ratio : 100,
    house_count: housing ? v.house_count : 1,
    is_regulated_at_acquisition: housing ? v.is_regulated_at_acquisition : false,
    is_regulated_at_transfer: housing ? v.is_regulated_at_transfer : false,
    residence_months: house ? v.residence_months : 0,
    is_temporary_two_house: tempTwo,
    new_house_acquisition_date: tempTwo ? v.new_house_acquisition_date : null,
    surcharge_excluded: house && v.house_count >= 2 && v.is_regulated_at_transfer ? v.surcharge_excluded : false,
    is_non_business_land: v.asset_type === 'LAND' ? v.is_non_business_land : false,
    is_unregistered: v.is_unregistered,
    remaining_basic_deduction: v.ui.other_transfer_this_year ? v.remaining_basic_deduction : 2_500_000,
  };
}
