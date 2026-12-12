import { addYears, differenceInMonths, format, isValid, parseISO } from 'date-fns';

/** 'YYYY-MM-DD' → Date | null */
export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = parseISO(value);
  return isValid(d) ? d : null;
}

export function toIsoDate(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

/** 만 개월 수(표시용). to < from 이면 null */
export function monthsBetween(from: string | null | undefined, to: string | null | undefined): number | null {
  const a = parseDate(from);
  const b = parseDate(to);
  if (!a || !b || b < a) return null;
  return differenceInMonths(b, a);
}

/** "10년 1개월" (front.md §7.2). 날짜가 없거나 순서가 틀리면 null */
export function formatPeriod(from: string | null | undefined, to: string | null | undefined): string | null {
  const m = monthsBetween(from, to);
  if (m === null) return null;
  return formatMonths(m);
}

export function formatMonths(total: number): string {
  const y = Math.floor(total / 12);
  const m = total % 12;
  if (y && m) return `${y}년 ${m}개월`;
  if (y) return `${y}년`;
  return `${m}개월`;
}

export function addYearsIso(value: string, years: number): string | null {
  const d = parseDate(value);
  return d ? toIsoDate(addYears(d, years)) : null;
}
