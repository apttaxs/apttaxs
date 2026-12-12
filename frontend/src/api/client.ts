import type { ApiErrorBody } from './types';

/** 백엔드 오류 형식(backend.md §3.7)을 담는 예외. status 0은 네트워크 오류·타임아웃입니다. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
}

export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';
export const USE_MOCK = import.meta.env.VITE_API_MOCK === 'true';
const TIMEOUT_MS = 10_000;

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export type Transport = (method: Method, path: string, body?: unknown) => Promise<unknown>;

const fetchTransport: Transport = async (method, path, body) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'HTTP_ERROR', err?.message ?? `요청 실패 (${res.status})`, err?.details ?? []);
  }
  return data;
};

let transport: Transport = fetchTransport;

/** 목업 모드에서 transport를 바꿔 끼웁니다(src/api/mock/server.ts). */
export function setTransport(t: Transport): void {
  transport = t;
}

export function qs(params: Record<string, string | number | undefined | null>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return '';
  return '?' + new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
}

export const api = {
  get: <T>(path: string) => transport('GET', path) as Promise<T>,
  post: <T>(path: string, body: unknown) => transport('POST', path, body) as Promise<T>,
  patch: <T>(path: string, body: unknown) => transport('PATCH', path, body) as Promise<T>,
  delete: (path: string) => transport('DELETE', path) as Promise<void>,
};
