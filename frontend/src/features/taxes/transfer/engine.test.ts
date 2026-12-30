import { describe, expect, it } from 'vitest';

import { RULE_SETS } from '../../../api/mock/data';
import { calculate, surcharge2026Options } from '../../../api/mock/engine';
import { calcTransfer, calcTransferYears, surchargeAddFor, toRequest, TRANSFER_DEFAULTS, type TransferInput } from './engine';

const EOK = 100_000_000;
const TODAY = '2026-11-26';
const inp = (o: Partial<TransferInput>): TransferInput => ({ ...TRANSFER_DEFAULTS, ...o });

describe('양도세 간편 계산', () => {
  it('1주택 12억 이하 2년 보유: 전액 비과세', () => {
    const r = calcTransfer(inp({ transferPrice: 10 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 2 }), 0, TODAY);
    expect(r.exemption).toBe('ONE_HOUSE_FULL');
    expect(r.total).toBe(0);
  });

  it('TC-02와 같은 조건(15억/6억, 경비 2천만, 보유·거주 10년): 총 4,009,500원, 장특 80%', () => {
    const r = calcTransfer(
      inp({ transferPrice: 15 * EOK, acquisitionPrice: 6 * EOK, expenses: 20_000_000, holdingYears: 10, residenceYears: 10 }),
      0,
      TODAY,
    );
    expect(r.exemption).toBe('ONE_HOUSE_HIGH_PRICE');
    expect(r.highPriceRatio).toBeCloseTo(0.2, 10);
    expect(r.ltcgRate).toBeCloseTo(0.8, 10);
    expect(r.ltcg).toBe(140_800_000);
    expect(r.total).toBe(4_009_500);
  });

  it('1년 보유 1주택: 비과세 아님, 단기세율 60%와 기본세율 비교', () => {
    const r = calcTransfer(inp({ transferPrice: 6 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 1 }), 0, TODAY);
    expect(r.exemptionNote).toBe('보유 2년 미만');
    expect(r.rateKind).toBe('short');
    expect(r.rate).toBe(0.6);
    expect(r.tax).toBe(Math.floor((1 * EOK - 2_500_000) * 0.6));
  });

  it('조정지역 2주택 중과: 2026.5.10 이후 +5%p, 장특 배제 / 한시 배제면 기본세율', () => {
    const base = { houseCount: 2 as const, transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 5, regulatedAtTransfer: true };
    const on = calcTransfer(inp(base), 0, TODAY);
    expect(on.rateKind).toBe('surcharge');
    expect(on.rate).toBeCloseTo(0.45, 10);
    expect(on.ltcg).toBe(0);
    const off = calcTransfer(inp({ ...base, surchargeSuspended: true }), 0, TODAY);
    expect(off.rateKind).toBe('basic');
    expect(off.ltcgRate).toBeCloseTo(0.1, 10);
    expect(off.total).toBeLessThan(on.total);
  });

  it('개편안 다주택 중과 단계: 2주택 2027 +5, 2028 +10, 2029 +20%p / 3주택 +10, +15, +30%p, 장특 배제', () => {
    const base = { transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 5, regulatedAtTransfer: true };
    const two = calcTransferYears(inp({ ...base, houseCount: 2 }), TODAY);
    expect(two.map((r) => r.rateKind)).toEqual(['surcharge', 'surcharge', 'surcharge', 'surcharge']);
    expect(two.map((r) => r.rateNote)).toEqual([
      expect.stringContaining('중과 5%p'),
      expect.stringContaining('중과 5%p'),
      expect.stringContaining('중과 10%p'),
      expect.stringContaining('중과 20%p'),
    ]);
    expect(two.every((r) => r.ltcg === 0)).toBe(true);
    const three = calcTransferYears(inp({ ...base, houseCount: 3 }), TODAY);
    expect(three.map((r) => r.rateNote)).toEqual([
      expect.stringContaining('중과 10%p'),
      expect.stringContaining('중과 10%p'),
      expect.stringContaining('중과 15%p'),
      expect.stringContaining('중과 30%p'),
    ]);
    // 세액이 가산세율과 맞는지(2027 2주택: 과세표준 × (기본+5%) − 누진공제)
    const r27 = two[1];
    expect(r27.tax).toBe(Math.max(0, Math.floor(r27.raw.summary.tax_base * r27.rate) - r27.progDeduction));
  });

  it('2026년 다주택 중과(부칙 제14조제2항): 저장용 계산·이듬해 초에 본 2026년 열도 같은 값, 2년 미만 보유는 제외', () => {
    const v = inp({ houseCount: 2, transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 5, regulatedAtTransfer: true });
    const r = calcTransfer(v, 0, TODAY);
    const req = toRequest(v, 0, TODAY);
    expect(calculate(req, RULE_SETS[0], surcharge2026Options(req)).summary.total_tax).toBe(r.total);
    expect(calcTransferYears({ ...v, holdingYears: 6 }, '2027-02-01')[0].rateNote).toContain('중과 5%p');
    expect(surchargeAddFor(2026, 2, 1)).toBe(0.2);
    expect(surchargeAddFor(2026, 3, 2)).toBe(0.1);
  });

  it('한시 배제 선택은 2026년 열에만: 2027년부터는 단계 중과', () => {
    const rs = calcTransferYears(inp({ houseCount: 2, transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 5, regulatedAtTransfer: true, surchargeSuspended: true }), TODAY);
    expect(rs.map((r) => r.rateKind)).toEqual(['basic', 'surcharge', 'surcharge', 'surcharge']);
  });

  it('2026·2027·2028·2029 열: 연도와 개편안 여부, 살고 있으면 거주기간도 늘어남', () => {
    const rs = calcTransferYears(inp({ transferPrice: 15 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 3, residenceYears: 3, livingNow: true }), TODAY);
    expect(rs.map((r) => r.year)).toEqual([2026, 2027, 2028, 2029]);
    expect(rs.map((r) => r.proposal)).toEqual([false, true, true, true]);
    expect(rs.map((r) => [r.holdingYears, r.residenceYears])).toEqual([[3, 3], [4, 4], [5, 5], [6, 6]]);
    // 2027 현행 32%, 2028 보유 10% + 거주 30% = 40%, 2029 거주 6년 × 8% = 48%
    expect(rs.map((r) => Math.round(r.ltcgRate * 100))).toEqual([24, 32, 40, 48]);
  });

  it('장특공제 개편: 10년 보유·5년 거주 → 2027 60%, 2028 50%, 2029 40%', () => {
    const v = inp({ transferPrice: 20 * EOK, acquisitionPrice: 8 * EOK, holdingYears: 9, residenceYears: 4, livingNow: true });
    // 내년부터 보유 10년·거주 5년 → 2027(현행) 60%. 이후는 보유·거주 1년씩 늘어남
    const v10 = { ...v, holdingYears: 10, residenceYears: 5, livingNow: false };
    expect(calcTransfer(v, 1, TODAY).ltcgRate).toBeCloseTo(0.6, 10);
    expect(calcTransfer(v10, 2, '2026-01-02').ltcgRate).toBeCloseTo(0.5, 10); // 2028 양도: 보유 12년(20%) + 거주 5년(30%)
    expect(calcTransfer(v10, 3, '2026-01-02').ltcgRate).toBeCloseTo(0.4, 10); // 2029 양도: 거주 5년 × 8%
  });

  it('장특공제 한도: 2028 20억, 2029 10억 · 공동명의는 지분만큼', () => {
    // 양도 100억, 취득 10억 → 과세 대상 차익 90억 × 88/100 = 79.2억, × 80% = 63.36억
    const v = inp({ transferPrice: 100 * EOK, acquisitionPrice: 10 * EOK, holdingYears: 12, residenceYears: 12 });
    const [y26, , y28, y29] = calcTransferYears(v, TODAY);
    expect(y26.ltcgCap).toBeNull();
    expect(y26.ltcgCut).toBe(0);
    expect(y28.ltcg).toBe(20 * EOK);
    expect(y29.ltcg).toBe(10 * EOK);
    expect(y29.ltcgCut).toBe(y26.ltcg - 10 * EOK);
    expect(y29.total).toBeGreaterThan(y28.total);
    const half = calcTransfer({ ...v, ownershipRatio: 50 }, 3, TODAY);
    expect(half.ltcgCap).toBe(5 * EOK);
    expect(half.ltcg).toBe(5 * EOK);
  });

  it('10년 거주 1주택(30억 이하): 2027년부터 기본공제 2,500만', () => {
    const v = inp({ transferPrice: 15 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 10, residenceYears: 10 });
    expect(calcTransfer(v, 0, TODAY).basic).toBe(2_500_000);
    expect(calcTransfer(v, 1, TODAY).basic).toBe(25_000_000);
    expect(calcTransfer({ ...v, transferPrice: 31 * EOK }, 1, TODAY).basic).toBe(2_500_000);
  });

  it('다주택(비조정) 2029: 거주 2년 미만이면 장특공제 없음', () => {
    const v = inp({ houseCount: 2, transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 10 });
    const rs = calcTransferYears(v, TODAY);
    expect(Math.round(rs[0].ltcgRate * 100)).toBe(20); // 현행 보유 10년 × 2%
    expect(Math.round(rs[2].ltcgRate * 100)).toBe(12); // 2028 보유 12년 × 1%
    expect(rs[3].ltcgRate).toBe(0);
  });

  it('일시적 2주택: 새 집 산 지 3년 안이면 비과세, 넘으면 과세', () => {
    const v = inp({ houseCount: 2, temporaryTwo: true, newHouseYears: 2, transferPrice: 10 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 5 });
    const rs = calcTransferYears(v, TODAY);
    expect(rs.map((r) => r.exemption)).toEqual(['ONE_HOUSE_FULL', 'ONE_HOUSE_FULL', 'NONE', 'NONE']);
    expect(rs[2].exemptionNote).toBe('새 집 산 지 3년 넘음');
  });

  it('공동명의 50%: 과세 대상 차익 절반', () => {
    const full = calcTransfer(inp({ houseCount: 2, transferPrice: 10 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 5 }), 0, TODAY);
    const half = calcTransfer(inp({ houseCount: 2, transferPrice: 10 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 5, ownershipRatio: 50 }), 0, TODAY);
    expect(half.taxableGain).toBe(full.taxableGain / 2);
    expect(half.total).toBeLessThan(full.total / 2 + 1);
  });

  it('일시적 2주택 처분기한: 보통 3년, 두 집 모두 조정대상지역(2026.8.4 이후 계약)이면 2년', () => {
    const v = inp({ houseCount: 2, temporaryTwo: true, newHouseYears: 0, transferPrice: 10 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 5, residenceYears: 3 });
    const exempt = (x: TransferInput) => calcTransferYears(x, TODAY).map((r) => r.total === 0);
    expect(exempt(v)).toEqual([true, true, true, true]);
    expect(exempt({ ...v, newHouseTwoYears: true })).toEqual([true, true, true, false]);
  });

  it('공제율 내역(보유·거주)이 실제 공제율과 같음', () => {
    const cases: Partial<TransferInput>[] = [
      { transferPrice: 15 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 10, residenceYears: 5 },
      { transferPrice: 15 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 4, residenceYears: 1 },
      { houseCount: 2, transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 8, residenceYears: 6 },
      { houseCount: 3, transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 2 },
      { houseCount: 2, regulatedAtTransfer: true, surchargeSuspended: true, transferPrice: 10 * EOK, acquisitionPrice: 5 * EOK, holdingYears: 6, residenceYears: 3 },
    ];
    for (const c of cases)
      for (const r of calcTransferYears(inp(c), TODAY)) expect(r.ltcgParts.percent).toBe(Math.round(r.ltcgRate * 100));
  });

  it('공제율 내역: 10년 보유·5년 거주 1주택 → 보유 40%+거주 20%, 2029엔 보유 없음', () => {
    const [y26, , , y29] = calcTransferYears(inp({ transferPrice: 15 * EOK, acquisitionPrice: 6 * EOK, holdingYears: 10, residenceYears: 5 }), TODAY);
    expect([y26.ltcgParts.hold?.percent, y26.ltcgParts.res?.percent]).toEqual([40, 20]);
    expect(y29.ltcgParts.hold).toBeNull();
    expect(y29.ltcgParts.res?.percent).toBe(40);
  });

  it('거주 2년 여부: 세율표는 같고 과세표준이 달라져 구간이 바뀜(10억→15억, 3년 보유, 조정지역 취득)', () => {
    const base = { transferPrice: 15 * EOK, acquisitionPrice: 10 * EOK, holdingYears: 3, regulatedAtAcquisition: true };
    const lived = calcTransfer(inp({ ...base, residenceYears: 2 }), 0, TODAY);
    expect(lived.taxBase).toBe(77_500_000);
    expect(lived.bracket).toEqual([50_000_000, 88_000_000]);
    expect(lived.rate).toBeCloseTo(0.24, 10);
    expect(lived.total).toBe(14_124_000);
    const not = calcTransfer(inp({ ...base, residenceYears: 0 }), 0, TODAY);
    expect(not.taxBase).toBe(467_500_000);
    expect(not.bracket).toEqual([300_000_000, 500_000_000]);
    expect(not.rate).toBeCloseTo(0.4, 10);
    expect(not.total).toBe(177_166_000);
  });
});
