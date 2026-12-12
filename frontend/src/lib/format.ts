/** 비율 문자열 → % 표시. "0.80" → "80%", "0.065" → "6.5%" (front.md §7.2) */
export function formatPercent(rate: string | number): string {
  const n = typeof rate === 'number' ? rate : Number(rate);
  if (!Number.isFinite(n)) return '-';
  const pct = Math.round(n * 10000) / 100; // 소수 둘째 자리까지
  return `${pct.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}%`;
}

/** 실효세율처럼 이미 % 단위인 문자열 → "0.46%" */
export function formatPercentValue(value: string | number): string {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return '-';
  return `${n.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/** "2026-11-17T09:00:00Z" → "2026-11-17 18:00" (로컬 시간) */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
