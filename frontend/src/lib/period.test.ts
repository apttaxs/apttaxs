import { formatPeriod } from './period';
import { formatPercent } from './format';

it.each([
  ['2016-03-01', '2026-04-01', '10년 1개월'],
  ['2016-03-01', '2026-03-01', '10년'],
  ['2025-09-01', '2026-06-01', '9개월'],
])('formatPeriod %s ~ %s', (a, b, expected) => expect(formatPeriod(a, b)).toBe(expected));

it('formatPeriod: 순서가 틀리면 null', () => expect(formatPeriod('2026-01-01', '2025-01-01')).toBeNull());

it('formatPercent', () => {
  expect(formatPercent('0.80')).toBe('80%');
  expect(formatPercent('0.065')).toBe('6.5%');
});
