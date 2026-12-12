/** 금액 문자열 해석·한글 단위 표시 (front.md §7.1, §7.2). 금액은 항상 원 단위 정수입니다. */

export const MAX_AMOUNT = 1_000_000_000_000;

const UNITS: Record<string, number> = {
  조: 1_000_000_000_000,
  억: 100_000_000,
  천만: 10_000_000,
  백만: 1_000_000,
  만: 10_000,
  천: 1_000,
};

/**
 * 문자열 → 정수. 숫자 이외 문자는 무시하고 한글 단위(조/억/천만/백만/만/천)를 해석합니다.
 * "1.5억" → 150000000, "6억 2,350만" → 623500000, "3,000만" → 30000000, "" → 0
 */
export function parseMoney(input: string): number {
  const s = input.replace(/[,\s원]/g, '');
  if (!s) return 0;

  const unitPattern = /(\d+(?:\.\d+)?)(조|억|천만|백만|만|천)/g;
  if (!/[조억만천]/.test(s)) {
    const digits = s.replace(/\D/g, '');
    return clamp(digits ? Number(digits) : 0);
  }

  let total = 0;
  let consumed = '';
  for (const m of s.matchAll(unitPattern)) {
    total += Number(m[1]) * UNITS[m[2]];
    consumed += m[0];
  }
  // 단위 없이 끝에 남은 숫자(예: "1억5000")는 원 단위로 더합니다.
  const rest = s.replace(unitPattern, '').replace(/\D/g, '');
  if (rest && consumed) total += Number(rest);
  return clamp(Math.floor(total));
}

function clamp(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), MAX_AMOUNT);
}

/** 1500000000 → "1,500,000,000" */
export function formatNumber(n: number): string {
  return Math.trunc(n).toLocaleString('ko-KR');
}

/** 4009500 → "4,009,500원" */
export function formatWon(n: number): string {
  return `${formatNumber(n)}원`;
}

/**
 * 한글 단위 표시. 1500000000 → "15억 원", 623500000 → "6억 2,350만 원", 9999 → "9,999원".
 * 만 원 미만 자리는 1만 원 이상일 때 생략합니다(표시용).
 */
export function toKoreanUnit(n: number): string {
  const v = Math.trunc(Math.abs(n));
  const sign = n < 0 ? '−' : '';
  if (v < 10_000) return `${sign}${formatNumber(v)}원`;
  const jo = Math.floor(v / 1_000_000_000_000);
  const eok = Math.floor((v % 1_000_000_000_000) / 100_000_000);
  const man = Math.floor((v % 100_000_000) / 10_000);
  const parts: string[] = [];
  if (jo) parts.push(`${formatNumber(jo)}조`);
  if (eok) parts.push(`${formatNumber(eok)}억`);
  if (man) parts.push(`${formatNumber(man)}만`);
  return `${sign}${parts.join(' ')} 원`;
}

/** 대략 표시: 4009500 → "약 401만 원" (만 원 단위 반올림) */
export function toApproxKorean(n: number): string {
  if (Math.abs(n) < 10_000) return formatWon(n);
  const rounded = Math.round(n / 10_000) * 10_000;
  return `약 ${toKoreanUnit(rounded)}`;
}
