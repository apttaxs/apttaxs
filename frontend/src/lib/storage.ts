/**
 * sessionStorage/localStorage 안전 래퍼 (front.md §9).
 * 사생활 보호 모드 등에서 접근이 실패해도 앱은 정상 동작해야 하므로 모든 접근을 try/catch로 감쌉니다.
 */
type Kind = 'local' | 'session';

function store(kind: Kind): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readJson<T>(kind: Kind, key: string): T | null {
  try {
    const raw = store(kind)?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJson(kind: Kind, key: string, value: unknown): void {
  try {
    store(kind)?.setItem(key, JSON.stringify(value));
  } catch {
    /* 무시 */
  }
}

export function readString(kind: Kind, key: string): string | null {
  try {
    return store(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeString(kind: Kind, key: string, value: string): void {
  try {
    store(kind)?.setItem(key, value);
  } catch {
    /* 무시 */
  }
}

export function removeKey(kind: Kind, key: string): void {
  try {
    store(kind)?.removeItem(key);
  } catch {
    /* 무시 */
  }
}

export const KEYS = {
  draft: 'realtax:draft',
  acquisitionDraft: 'realtax:acquisitionDraft',
  holdingDraft: 'realtax:holdingDraft',
  transferQuickDraft: 'realtax:transferQuickDraft',
  lastResult: 'realtax:lastResult',
  theme: 'realtax:theme',
  mockDb: 'realtax:mock:calculations',
} as const;
