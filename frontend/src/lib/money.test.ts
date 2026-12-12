import { formatWon, parseMoney, toApproxKorean, toKoreanUnit } from './money';

describe('toKoreanUnit', () => {
  it.each([
    [0, '0원'],
    [9_999, '9,999원'],
    [10_000, '1만 원'],
    [100_000_000, '1억 원'],
    [623_500_000, '6억 2,350만 원'],
    [1_200_000_000, '12억 원'],
    [1_500_000_000, '15억 원'],
    [1_000_000_000_000, '1조 원'],
  ])('%d → %s', (n, expected) => expect(toKoreanUnit(n)).toBe(expected));
});

describe('parseMoney', () => {
  it.each([
    ['', 0],
    ['1500000000', 1_500_000_000],
    ['1,500,000,000원', 1_500_000_000],
    ['15억', 1_500_000_000],
    ['1.5억', 150_000_000],
    ['3,000만', 30_000_000],
    ['6억 2,350만', 623_500_000],
    ['1억5000', 100_005_000],
    ['abc', 0],
    ['99조', 1_000_000_000_000],
  ])('%s → %d', (s, expected) => expect(parseMoney(s)).toBe(expected));
});

it('formatWon / toApproxKorean', () => {
  expect(formatWon(4_009_500)).toBe('4,009,500원');
  expect(toApproxKorean(4_009_500)).toBe('약 401만 원');
});
