import { describe, expect, it } from 'vitest';

import { acquisitionRate, calcAcquisition, calcAcquisitionNow, standardRate, type AcquisitionInput } from './acquisition/engine';
import { calcHolding, calcHoldingYears, oneHouseCredit, type HoldingInput } from './holding/engine';

const EOK = 100_000_000;
const acq = (o: Partial<AcquisitionInput>) =>
  calcAcquisition({ price: 0, houseCount: 1, regulated: false, temporaryTwo: false, over85: false, firstHome: false, ...o });
const hold = (o: Partial<HoldingInput> = {}): HoldingInput => ({
  houseCount: 1,
  totalPrice: 0,
  residing: true,
  residingPrice: 0,
  adjusted: false,
  age: 50,
  holdingYears: 0,
  residenceYears: 0,
  ...o,
});
const line = (r: { lines: { label: string; amount: number }[] }, label: string) => r.lines.find((l) => l.label === label)?.amount;

describe('취득세', () => {
  it('표준세율: 6억 이하 1%, 9억 초과 3%, 그 사이 비례(소수 넷째 자리)', () => {
    expect(standardRate(6 * EOK)).toBe(0.01);
    expect(standardRate(7.5 * EOK)).toBeCloseTo(0.02, 10);
    expect(standardRate(8 * EOK)).toBeCloseTo(0.023333, 10);
    expect(standardRate(9 * EOK)).toBeCloseTo(0.03, 10);
    expect(standardRate(10 * EOK)).toBe(0.03);
  });

  it('6억 1주택 85㎡ 이하: 취득세 600만 + 지방교육세 60만', () => {
    const r = acq({ price: 6 * EOK });
    expect(line(r, '취득세')).toBe(6_000_000);
    expect(line(r, '지방교육세')).toBe(600_000);
    expect(line(r, '농어촌특별세')).toBe(0);
    expect(r.total).toBe(6_600_000);
  });

  it('8억 1주택: 2.3333%', () => {
    const r = acq({ price: 8 * EOK });
    expect(line(r, '취득세')).toBe(18_666_400);
    expect(line(r, '지방교육세')).toBe(1_866_640);
  });

  it('10억 1주택 85㎡ 초과: 3% + 0.3% + 0.2%', () => {
    expect(acq({ price: 10 * EOK, over85: true }).total).toBe(35_000_000);
  });

  it('중과: 조정 2주택 8%, 비조정 3주택 8%, 4주택 12%', () => {
    expect(acquisitionRate({ price: 10 * EOK, houseCount: 2, regulated: false, temporaryTwo: false }).rate).toBe(0.03);
    expect(acquisitionRate({ price: 10 * EOK, houseCount: 2, regulated: true, temporaryTwo: true }).heavy).toBe(false);
    expect(acq({ price: 10 * EOK, houseCount: 2, regulated: true, over85: true }).total).toBe(80_000_000 + 4_000_000 + 6_000_000);
    expect(acquisitionRate({ price: 5 * EOK, houseCount: 3, regulated: false, temporaryTwo: false }).rate).toBe(0.08);
    expect(acquisitionRate({ price: 5 * EOK, houseCount: 3, regulated: true, temporaryTwo: false }).rate).toBe(0.12);
    expect(acq({ price: 10 * EOK, houseCount: 4, over85: true }).total).toBe(120_000_000 + 4_000_000 + 10_000_000);
  });

  it('생애최초: 12억 이하 200만 원 한도 감면', () => {
    expect(acq({ price: 5 * EOK, firstHome: true }).total).toBe(5_000_000 - 2_000_000 + 500_000);
    expect(acq({ price: 1 * EOK, firstHome: true }).total).toBe(100_000); // 취득세 100만 전액 감면 + 교육세 10만
    const over = acq({ price: 13 * EOK, firstHome: true });
    expect(line(over, '생애최초 감면')).toBeUndefined();
    expect(over.notes.join()).toMatch(/12억/);
  });
});

describe('취득세 지금 사면', () => {
  const now = (o: Partial<AcquisitionInput>) =>
    calcAcquisitionNow({ kind: 'house', price: 0, houseCount: 1, regulated: false, temporaryTwo: false, over85: false, firstHome: false, ...o });

  it('조정지역 10억: 1주택 3% · 2주택 8% · 3주택 12% · 4주택 이상 12%', () => {
    expect([1, 2, 3, 4].map((n) => now({ price: 10 * EOK, regulated: true, houseCount: n as 1 | 2 | 3 | 4 }).total)).toEqual([33_000_000, 84_000_000, 124_000_000, 124_000_000]);
    expect(now({ price: 10 * EOK, regulated: true, houseCount: 2 }).badge).toBe('취득 후 2주택');
  });

  it('숨겨진 선택은 쓰지 않음: 1주택이면 조정지역·일시적 2주택 무시, 다주택이면 생애최초 무시', () => {
    expect(now({ price: 5 * EOK, houseCount: 2, regulated: true, temporaryTwo: true }).rate).toBe(0.01);
    expect(now({ price: 5 * EOK, houseCount: 2, firstHome: true }).reduction).toBe(0);
    expect(now({ price: 8 * EOK, firstHome: true }).reduction).toBe(2_000_000);
    expect(now({ price: 8 * EOK }).rateFormula).toBe('8 × 2/3 − 3 = 2.3333%');
  });

  it('오피스텔: 4% + 교육세 0.4% + 농특세 0.2% = 4.6%, 주택 수·생애최초 무관', () => {
    expect(now({ kind: 'officetel', price: 3 * EOK, houseCount: 3, regulated: true, firstHome: true })).toMatchObject({
      rate: 0.04, acqTax: 12_000_000, eduTax: 1_200_000, farmTax: 600_000, reduction: 0, total: 13_800_000, heavy: false, badge: '오피스텔',
    });
  });
});

describe('보유세 (2026 현행)', () => {
  it('1주택 공시 10억: 재산세만(종부세 12억 공제 이하)', () => {
    const r = calcHolding(hold({ totalPrice: 10 * EOK }));
    expect(line(r, '재산세')).toBe(1_170_000);
    expect(line(r, '도시지역분')).toBe(630_000);
    expect(line(r, '지방교육세')).toBe(234_000);
    expect(r.comprehensiveTax).toBe(0);
    expect(r.total).toBe(2_034_000);
  });

  it('1주택 공시 5억: 공정시장가액비율 44% + 특례세율', () => {
    const r = calcHolding(hold({ totalPrice: 5 * EOK }));
    expect(line(r, '재산세')).toBe(260_000);
    expect(r.total).toBe(260_000 + 308_000 + 52_000);
  });

  it('2주택 합계 20억: 9억 공제 × 60% → 과세표준 6.6억, 재산세 중복분 공제 + 농특세', () => {
    const r = calcHolding(hold({ houseCount: 2, totalPrice: 20 * EOK, age: 70, holdingYears: 20 }));
    expect(r.propertyTax).toBe(3_540_000 + 1_680_000 + 708_000);
    expect(r.comp.base).toBe(6.6 * EOK);
    expect(r.comp.gross).toBe(4_200_000); // 3억×0.5% + 3억×0.7% + 0.6억×1%
    expect(r.comp.propertyCredit).toBe(1_584_000);
    expect(r.comp.tax).toBe(2_616_000); // 2주택이라 세액공제 없음
    expect(r.comp.farm).toBe(523_200);
    expect(r.total).toBe(5_928_000 + 3_139_200);
  });

  it('1세대1주택 세액공제는 합계 80% 한도', () => {
    expect(oneHouseCredit(72, 16).total).toBe(0.8);
    expect(oneHouseCredit(62, 6).total).toBeCloseTo(0.4, 10);
    expect(oneHouseCredit(40, 3).total).toBe(0);
    const r = calcHolding(hold({ totalPrice: 30 * EOK, age: 72, holdingYears: 16 }));
    expect(r.comp.creditRate).toBe(0.8);
  });
});

describe('보유세 4년 비교 (2026 현행 · 2027~ 9.1 수정안)', () => {
  it('연도는 2026~2029 고정 (2029는 2028 규칙)', () => {
    const rs = calcHoldingYears(hold({ totalPrice: 15 * EOK }));
    expect(rs.map((r) => r.year)).toEqual([2026, 2027, 2028, 2029]);
    expect(rs[3].comp.tax).toBe(rs[2].comp.tax);
  });

  it('실거주 1주택 15억: 2027부터 14억 공제 + 70% → 종부세 감소', () => {
    const [y26, y27, y28] = calcHoldingYears(hold({ totalPrice: 15 * EOK }));
    expect(y26.comp.tax).toBe(576_000);
    expect(y27.comp.deduction).toBe(14 * EOK);
    expect(y27.comp.fairRatio).toBe(0.7);
    expect(y27.comp.base).toBe(0.7 * EOK);
    expect(y27.comp.tax).toBe(224_000);
    expect(y28.comp.tax).toBe(224_000);
    expect(y27.propertyTax).toBe(y26.propertyTax); // 재산세는 개편 대상 아님
  });

  it('비거주 1주택(2026.12.2 국회 통과): 14억 초과면 공제 12억, 14억 이하면 종부세 없음', () => {
    expect(calcHoldingYears(hold({ totalPrice: 15 * EOK, residing: false }))[1].comp.tax).toBe(672_000);
    const y27 = calcHoldingYears(hold({ totalPrice: 13 * EOK, residing: false }))[1];
    expect(y27.comp.exempt).toBe(true);
    expect(y27.comp.base).toBe(0);
    expect(y27.comp.tax).toBe(0);
    expect(calcHoldingYears(hold({ totalPrice: 13 * EOK, residing: false }))[0].comp.tax).toBeGreaterThan(0); // 2026 현행은 12억 공제
  });

  it('무거주 2주택 20억(조정지역): 공제 4억 · 2027 경과세율 + 세부담상한, 2028 80%', () => {
    const [, y27, y28] = calcHoldingYears(hold({ houseCount: 2, totalPrice: 20 * EOK, adjusted: true }));
    expect(y27.comp.base).toBe(11.2 * EOK);
    expect(y27.comp.gross).toBe(10_360_000); // 150만 + 210만 + 5.2억×1.3%
    expect(y27.comp.capCut).toBe(1_978_000); // (354만+767.2만) − 615.6만×150%
    expect(y27.comp.tax).toBe(5_694_000);
    expect(y28.comp.fairRatio).toBe(0.8);
    expect(y28.comp.base).toBe(12.8 * EOK);
    expect(y28.comp.tax).toBe(9_928_000);
  });

  it('다주택 기본공제: 4억 + 5억 × 거주주택 비중', () => {
    const [, y27] = calcHoldingYears(hold({ houseCount: 2, totalPrice: 20 * EOK, residingPrice: 10 * EOK }));
    expect(y27.comp.deduction).toBe(6.5 * EOK);
    expect(y27.comp.base).toBe(Math.floor(13.5 * EOK * 0.7));
  });

  it('3채 이상: 2027 중과 유지 · 2028 일원화 + 80%', () => {
    const [y26, y27, y28] = calcHoldingYears(hold({ houseCount: 3, totalPrice: 40 * EOK }));
    expect(y26.comp.rateNote).toBe('현행 3주택 이상 중과세율');
    expect(y27.comp.rateNote).toBe('3주택 이상 중과세율(현행 유지)');
    expect(y28.comp.fairRatio).toBe(0.8);
  });

  it('세액공제: 2027 거주/보유½ 중 큰 쪽 · 800만 한도, 2028 거주만 · 600만 한도', () => {
    expect(oneHouseCredit(50, 20, 0, 2027).periodRate).toBe(0.25);
    expect(oneHouseCredit(50, 20, 10, 2027).periodRate).toBe(0.4);
    expect(oneHouseCredit(50, 20, 0, 2028).periodRate).toBe(0);
    const [, y27, y28] = calcHoldingYears(hold({ totalPrice: 30 * EOK, age: 72, holdingYears: 16, residenceYears: 16 }));
    expect(y27.comp.creditAmt).toBe(6_675_200); // 80% < 800만
    expect(y27.comp.tax).toBe(1_668_800);
    expect(y28.comp.creditAmt).toBe(6_000_000); // 600만 한도
    expect(y28.comp.tax).toBe(2_344_000);
  });
});

it('종부세 과세 기준선(제7조): 2027년부터 다주택도 공시가격 합계 9억 이하면 종부세 없음', () => {
  const two = (totalPrice: number) =>
    calcHoldingYears({ houseCount: 2, totalPrice, residing: false, residingPrice: 0, adjusted: false, age: 50, holdingYears: 0, residenceYears: 0 });
  for (const r of two(900_000_000)) expect(r.comprehensiveTax).toBe(0);
  expect(two(910_000_000)[1].comprehensiveTax).toBeGreaterThan(0);
});
