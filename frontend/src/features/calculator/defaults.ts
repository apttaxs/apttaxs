import type { CalculationRequest } from '../../api/types';
import { todayIso } from '../../lib/period';
import type { CalcFormValues } from './schema';

/** 폼 기본값. 화면 전용 필드(소재지, 공동명의 여부 등)는 ui 객체에 둡니다. */
export function defaultFormValues(): CalcFormValues {
  return {
    asset_type: 'HOUSE',
    acquisition_cause: 'PURCHASE',
    acquisition_date: null,
    transfer_date: todayIso(),
    decedent_acquisition_date: null,
    acquisition_price: 0,
    transfer_price: 0,
    expenses: { acquisition_tax: 0, brokerage_fee: 0, legal_fee: 0, capital_expenditure: 0, other: 0 },
    ownership_ratio: 100,
    house_count: 1,
    is_regulated_at_acquisition: false,
    is_regulated_at_transfer: false,
    residence_months: 0,
    is_temporary_two_house: false,
    new_house_acquisition_date: null,
    surcharge_excluded: false,
    is_non_business_land: false,
    is_unregistered: false,
    remaining_basic_deduction: 2_500_000,
    ui: {
      joint_ownership: false,
      other_transfer_this_year: false,
      sido: '',
      sigungu: '',
      regulated_acq_manual: false,
      regulated_tr_manual: false,
    },
  };
}

/** 저장된 요청(이력 상세의 "다시 계산")을 폼 값으로 되돌립니다. */
export function formValuesFromRequest(req: CalculationRequest): CalcFormValues {
  const base = defaultFormValues();
  return {
    ...base,
    ...req,
    expenses: { ...base.expenses, ...req.expenses },
    ui: {
      ...base.ui,
      joint_ownership: req.ownership_ratio !== 100,
      other_transfer_this_year: req.remaining_basic_deduction !== 2_500_000,
      // 소재지는 요청에 없으므로 조정지역 값은 "직접 수정함"으로 보존합니다.
      regulated_acq_manual: true,
      regulated_tr_manual: true,
    },
  };
}
