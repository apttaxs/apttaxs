/** 목업 엔진을 백엔드와 같은 검증 케이스(backend.md §6)로 확인합니다. */
import type { CalculationRequest } from '../types';
import { RULE_SETS } from './data';
import { calculate, filingDeadline, fullYearsMonths, SUSPENDED_WARNING } from './engine';

const rs = RULE_SETS[0];
const req = (p: Partial<CalculationRequest> & { expense?: number }): CalculationRequest => {
  const { expense = 0, ...rest } = p;
  return {
    asset_type: 'HOUSE',
    acquisition_cause: 'PURCHASE',
    acquisition_date: '2016-03-01',
    transfer_date: '2026-04-01',
    decedent_acquisition_date: null,
    acquisition_price: 0,
    transfer_price: 1,
    expenses: { acquisition_tax: 0, brokerage_fee: 0, legal_fee: 0, capital_expenditure: 0, other: expense },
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
    ...rest,
  };
};
const TC02 = { acquisition_date: '2016-03-01', transfer_date: '2026-04-01', acquisition_price: 600_000_000, transfer_price: 1_500_000_000, expense: 20_000_000, residence_months: 120 };

it('기간·신고기한', () => {
  expect(fullYearsMonths('2016-03-01', '2026-02-28')).toEqual([9, 119]);
  expect(fullYearsMonths('2026-01-31', '2026-02-28')).toEqual([0, 1]);
  expect(filingDeadline('2026-12-15')).toBe('2027-02-28');
});

it('TC-01 전액 비과세', () => {
  const r = calculate(req({ acquisition_date: '2018-06-01', transfer_date: '2026-03-15', acquisition_price: 500_000_000, transfer_price: 1_000_000_000 }), rs);
  expect(r.summary).toMatchObject({ exemption_type: 'ONE_HOUSE_FULL', total_tax: 0, is_tax_exempt: true });
  expect(r.steps.at(-1)?.code).toBe('EXEMPTION');
});

it('TC-02 고가주택 80%', () => {
  const r = calculate(req(TC02), rs);
  expect(r.summary).toMatchObject({
    transfer_gain: 880_000_000,
    taxable_gain: 176_000_000,
    ltcg_deduction_rate: '0.80',
    ltcg_deduction: 140_800_000,
    tax_base: 32_700_000,
    capital_gains_tax: 3_645_000,
    local_income_tax: 364_500,
    total_tax: 4_009_500,
    effective_tax_rate: '0.46',
    filing_deadline: '2026-06-30',
    applied_rate_label: '기본세율 15% (누진공제 1,260,000원)',
  });
  expect(r.periods).toEqual({ holding_years: 10, holding_months: 121, rate_holding_months: 121, residence_years: 10 });
});

it('TC-03 2주택 일반과세', () =>
  expect(
    calculate(req({ acquisition_date: '2020-01-10', transfer_date: '2026-02-10', acquisition_price: 300_000_000, transfer_price: 400_000_000, expense: 10_000_000, house_count: 2 }), rs).summary
      .total_tax,
  ).toBe(13_912_800));

it('TC-04 단기 비교과세', () => {
  const r = calculate(req({ acquisition_date: '2025-09-01', transfer_date: '2026-06-01', acquisition_price: 500_000_000, transfer_price: 550_000_000 }), rs);
  expect(r.rate_comparison.map((c) => [c.rate_type, c.tax, c.applied])).toEqual([
    ['PROGRESSIVE', 5_865_000, false],
    ['SHORT_TERM', 33_250_000, true],
  ]);
  expect(r.summary.total_tax).toBe(36_575_000);
});

it('TC-05 비사업용 토지', () => {
  const r = calculate(
    req({ asset_type: 'LAND', is_non_business_land: true, acquisition_date: '2015-05-01', transfer_date: '2026-05-02', acquisition_price: 100_000_000, transfer_price: 300_000_000, expense: 5_000_000 }),
    rs,
  );
  expect(r.summary).toMatchObject({ ltcg_deduction: 42_900_000, capital_gains_tax: 51_880_000, total_tax: 57_068_000, applied_rate_type: 'PROGRESSIVE_SURCHARGE' });
});

const TC06 = { acquisition_date: '2019-01-01', transfer_date: '2026-01-15', acquisition_price: 400_000_000, transfer_price: 900_000_000, house_count: 2, is_temporary_two_house: true, new_house_acquisition_date: '2024-03-01' };
it('TC-06 일시적 2주택 비과세', () => expect(calculate(req(TC06), rs).summary.exemption_type).toBe('ONE_HOUSE_FULL'));
it('TC-07 처분기한 초과', () => {
  const r = calculate(req({ ...TC06, new_house_acquisition_date: '2022-12-01' }), rs);
  expect(r.summary).toMatchObject({ exemption_type: 'NONE', capital_gains_tax: 145_060_000, total_tax: 159_566_000 });
  expect(r.warnings.some((w) => w.includes('처분기한'))).toBe(true);
});

it('TC-08 조정지역 거주요건 미충족', () =>
  expect(
    calculate(req({ acquisition_date: '2018-01-10', transfer_date: '2026-03-10', acquisition_price: 700_000_000, transfer_price: 1_000_000_000, is_regulated_at_acquisition: true, residence_months: 12 }), rs)
      .summary,
  ).toMatchObject({ exemption_type: 'NONE', ltcg_deduction_rate: '0.16', capital_gains_tax: 74_870_000 }));

it('TC-09 한시 배제 기간', () => {
  const r = calculate(req({ acquisition_date: '2015-06-01', transfer_date: '2025-06-02', acquisition_price: 500_000_000, transfer_price: 800_000_000, house_count: 2, is_regulated_at_transfer: true }), rs);
  expect(r.summary).toMatchObject({ applied_rate_type: 'PROGRESSIVE', ltcg_deduction_rate: '0.20' });
  expect(r.warnings).toContain(SUSPENDED_WARNING);
});

it('TC-10 한시 배제 종료 후 3주택 중과', () => {
  const ended = { ...rs, surcharges: rs.surcharges.map((s) => (s.code.startsWith('MULTI') ? { ...s, suspended_to: '2021-12-31' } : s)) };
  const r = calculate(req({ acquisition_date: '2015-06-01', transfer_date: '2026-08-03', acquisition_price: 500_000_000, transfer_price: 800_000_000, house_count: 3, is_regulated_at_transfer: true }), ended);
  expect(r.summary).toMatchObject({ ltcg_deduction: 0, applied_rate_type: 'PROGRESSIVE_SURCHARGE', capital_gains_tax: 182_360_000 });
});

it('TC-11 미등기', () =>
  expect(
    calculate(req({ asset_type: 'LAND', acquisition_date: '2015-01-01', transfer_date: '2026-01-02', acquisition_price: 100_000_000, transfer_price: 200_000_000, is_unregistered: true }), rs).summary,
  ).toMatchObject({ ltcg_deduction: 0, basic_deduction: 0, capital_gains_tax: 70_000_000, applied_rate_type: 'UNREGISTERED' }));

it('TC-12 양도차손', () => {
  const r = calculate(req({ acquisition_date: '2018-06-01', transfer_date: '2026-03-15', acquisition_price: 500_000_000, transfer_price: 400_000_000, house_count: 3 }), rs);
  expect(r.summary).toMatchObject({ total_tax: 0, effective_tax_rate: '0.00' });
  expect(r.warnings).toContain('양도차손이 발생했습니다.');
});

it('TC-13 지분 50%', () =>
  expect(calculate(req({ ...TC02, ownership_ratio: 50 }), rs).summary).toMatchObject({ taxable_gain: 88_000_000, tax_base: 15_100_000, total_tax: 1_105_500 }));

it('TC-14 경계값', () => {
  const at = (tp: number) => calculate(req({ acquisition_date: '2018-06-01', transfer_date: '2026-03-15', acquisition_price: 500_000_000, transfer_price: tp }), rs).summary.exemption_type;
  expect(at(1_200_000_000)).toBe('ONE_HOUSE_FULL');
  expect(at(1_200_000_001)).toBe('ONE_HOUSE_HIGH_PRICE');
  expect(calculate(req({ acquisition_date: '2024-03-01', transfer_date: '2026-03-01', acquisition_price: 500_000_000, transfer_price: 600_000_000 }), rs).summary.exemption_type).toBe('ONE_HOUSE_FULL');
  expect(
    calculate(req({ asset_type: 'LAND', acquisition_date: '2023-01-01', transfer_date: '2025-06-01', acquisition_price: 100_000_000, transfer_price: 116_500_000 }), rs).summary,
  ).toMatchObject({ tax_base: 14_000_000, capital_gains_tax: 840_000 });
});

it('TC-15 상속 세율 판정 보유기간', () => {
  const r = calculate(
    req({ asset_type: 'LAND', acquisition_cause: 'INHERITANCE', acquisition_date: '2025-10-01', decedent_acquisition_date: '2010-01-01', transfer_date: '2026-03-01', acquisition_price: 100_000_000, transfer_price: 200_000_000 }),
    rs,
  );
  expect(r.periods.rate_holding_months).toBe(194);
  expect(r.rate_comparison.some((c) => c.rate_type === 'SHORT_TERM')).toBe(false);
  expect(r.summary).toMatchObject({ ltcg_deduction: 0, capital_gains_tax: 18_685_000 });
});
