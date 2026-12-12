import { defaultFormValues } from './defaults';
import { calcSchema, toRequest, type CalcFormValues } from './schema';

const valid = (patch: Partial<CalcFormValues> = {}): CalcFormValues => ({
  ...defaultFormValues(),
  acquisition_date: '2016-03-01',
  transfer_date: '2026-04-01',
  acquisition_price: 600_000_000,
  transfer_price: 1_500_000_000,
  ...patch,
});

const issues = (v: CalcFormValues) => {
  const r = calcSchema.safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('calcSchema (V1·V6·V7·V9·V10)', () => {
  it('정상 입력', () => expect(issues(valid())).toEqual([]));
  it('V1 양도일 <= 취득일', () => expect(issues(valid({ transfer_date: '2016-03-01' }))).toContain('transfer_date: 양도일은 취득일보다 뒤여야 합니다.'));
  it('V6 거주기간 > 보유기간', () => expect(issues(valid({ residence_months: 200 }))).toContain('residence_months: 거주기간이 보유기간보다 깁니다.'));
  it('V7 일시적 2주택은 2채 + 신규 취득일', () => {
    const errs = issues(valid({ is_temporary_two_house: true, house_count: 3 }));
    expect(errs).toContain('house_count: 일시적 2주택은 보유 주택 수가 2여야 합니다.');
    expect(errs).toContain('new_house_acquisition_date: 신규 주택 취득일을 입력하세요.');
  });
  it('V9 피상속인 취득일은 상속일 이전', () =>
    expect(issues(valid({ acquisition_cause: 'INHERITANCE', decedent_acquisition_date: '2020-01-01' }))).toContain(
      'decedent_acquisition_date: 피상속인 취득일은 상속일보다 앞서야 합니다.',
    ));
  it('V10 비사업용 토지는 토지만', () => expect(issues(valid({ is_non_business_land: true }))).toContain('is_non_business_land: 비사업용 토지는 토지에만 해당합니다.'));
  it('양도가액 0', () => expect(issues(valid({ transfer_price: 0 }))).toContain('transfer_price: 양도가액을 입력하세요.'));
});

describe('toRequest: 숨겨진 필드는 기본값으로', () => {
  it('토지가 아니면 비사업용 false, 주택이 아니면 주택 관련 기본값', () => {
    const req = toRequest(valid({ asset_type: 'BUILDING', is_non_business_land: true, house_count: 3, residence_months: 24, is_regulated_at_transfer: true }));
    expect(req).toMatchObject({ is_non_business_land: false, house_count: 1, residence_months: 0, is_regulated_at_transfer: false });
  });
  it('공동명의를 끄면 지분 100, 기본공제 체크를 끄면 250만', () => {
    const v = valid({ ownership_ratio: 50, remaining_basic_deduction: 0 });
    expect(toRequest(v)).toMatchObject({ ownership_ratio: 100, remaining_basic_deduction: 2_500_000 });
  });
});
