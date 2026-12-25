/**
 * 목업 API 서버 (VITE_API_MOCK=true). backend.md §3의 엔드포인트·오류 형식을 브라우저 안에서 흉내 냅니다.
 * 계산 이력은 localStorage(realtax:mock:calculations)에 저장하고, 접근이 막히면 메모리에만 둡니다.
 */
import { KEYS, readJson, writeJson } from '../../lib/storage';
import { ApiError, type Transport } from '../client';
import type {
  CalculationDetail,
  CalculationListItem,
  CalculationRequest,
  CalculationResult,
  SaveCalculationRequest,
  TaxRulesResponse,
} from '../types';
import { REGIONS, REGULATED_AREAS, RULE_SETS, type MockRuleSet } from './data';
import { calculate, fullYearsMonths, surcharge2026Options } from './engine';

const LATENCY_MS = 250;
const ASSET_LABEL: Record<string, string> = {
  HOUSE: '주택',
  OCCUPANCY_RIGHT: '조합원입주권',
  PRESALE_RIGHT: '분양권',
  LAND: '토지',
  BUILDING: '건물',
};

interface Db {
  seq: number;
  rows: CalculationDetail[];
}

let memory: Db = readJson<Db>('local', KEYS.mockDb) ?? { seq: 0, rows: [] };
const persist = () => writeJson('local', KEYS.mockDb, memory);

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const todayIso = () => new Date().toISOString().slice(0, 10);

function findRuleSet(date: string): MockRuleSet | null {
  return (
    [...RULE_SETS]
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))
      .find((r) => r.effective_from <= date && (r.effective_to === null || date < r.effective_to)) ?? null
  );
}

/** backend.md §3.2 검증 V1~V10 */
function validate(v: CalculationRequest): void {
  const d: { field: string; message: string }[] = [];
  const add = (field: string, message: string) => d.push({ field, message });
  if (!v.acquisition_date) add('acquisition_date', '취득일을 입력하세요.');
  if (!v.transfer_date) add('transfer_date', '양도일을 입력하세요.');
  if (v.acquisition_date && v.transfer_date && v.transfer_date <= v.acquisition_date)
    add('transfer_date', '양도일은 취득일보다 뒤여야 합니다.');
  if (!(v.transfer_price > 0)) add('transfer_price', '양도가액은 0보다 커야 합니다.');
  for (const f of ['acquisition_price', 'transfer_price'] as const)
    if (v[f] > 1e12) add(f, '금액이 너무 큽니다.');
  if (!(v.ownership_ratio > 0 && v.ownership_ratio <= 100)) add('ownership_ratio', '지분율은 0 초과 100 이하로 입력하세요.');
  if (v.asset_type === 'HOUSE' && v.house_count < 1) add('house_count', '보유 주택 수는 1 이상이어야 합니다.');
  if (v.acquisition_date && v.transfer_date) {
    const [, months] = fullYearsMonths(v.acquisition_date, v.transfer_date);
    if (v.residence_months > months) add('residence_months', '거주기간이 보유기간보다 깁니다.');
  }
  if (v.is_temporary_two_house) {
    if (v.house_count !== 2) add('house_count', '일시적 2주택은 보유 주택 수가 2여야 합니다.');
    if (!v.new_house_acquisition_date) add('new_house_acquisition_date', '신규 주택 취득일을 입력하세요.');
  }
  if (v.decedent_acquisition_date && v.acquisition_date && v.decedent_acquisition_date > v.acquisition_date)
    add('decedent_acquisition_date', '피상속인 취득일은 상속일보다 앞서야 합니다.');
  if (v.is_non_business_land && v.asset_type !== 'LAND') add('is_non_business_land', '비사업용 토지는 토지에만 해당합니다.');
  if (d.length) throw new ApiError(422, 'VALIDATION_ERROR', '입력값을 확인해 주세요.', d);
}

function compute(input: CalculationRequest): CalculationResult {
  validate(input);
  const rs = findRuleSet(input.transfer_date);
  if (!rs) throw new ApiError(409, 'RULE_SET_NOT_FOUND', '해당 양도일에 적용할 세법 데이터가 없습니다.');
  return calculate(input, rs, surcharge2026Options(input));
}

function getRow(id: number): CalculationDetail {
  const row = memory.rows.find((r) => r.id === id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', '계산 이력을 찾을 수 없습니다.');
  return row;
}

function toListItem(r: CalculationDetail): CalculationListItem {
  return {
    id: r.id,
    title: r.title,
    asset_type: r.input.asset_type,
    acquisition_date: r.input.acquisition_date,
    transfer_date: r.input.transfer_date,
    transfer_price: r.input.transfer_price,
    is_tax_exempt: r.result.summary.is_tax_exempt,
    total_tax: r.result.summary.total_tax,
    created_at: r.created_at,
  };
}

function taxRules(date: string): TaxRulesResponse {
  const rs = findRuleSet(date);
  if (!rs) throw new ApiError(409, 'RULE_SET_NOT_FOUND', '해당 날짜에 적용할 세법 데이터가 없습니다.');
  const toRows = (rows: [number, number | null, string][]) => rows.map(([min_years, max_years, rate]) => ({ min_years, max_years, rate }));
  return {
    rule_set: { id: rs.id, name: rs.name, effective_from: rs.effective_from, effective_to: rs.effective_to, source_url: rs.source_url },
    brackets: rs.brackets.map(([lower_bound, upper_bound, rate, progressive_deduction]) => ({ lower_bound, upper_bound, rate, progressive_deduction })),
    short_term_rates: rs.short_term_rates.map(([asset_group, min_months, max_months, rate]) => ({ asset_group, min_months, max_months, rate })),
    surcharges: rs.surcharges.map((s) => ({
      ...s,
      suspended:
        (s.suspended_from !== null || s.suspended_to !== null) &&
        (s.suspended_from === null || s.suspended_from <= date) &&
        (s.suspended_to === null || date <= s.suspended_to),
    })),
    ltcg_rates: {
      GENERAL: toRows(rs.ltcg_rates.GENERAL),
      ONE_HOUSE_HOLDING: toRows(rs.ltcg_rates.ONE_HOUSE_HOLDING),
      ONE_HOUSE_RESIDENCE: toRows(rs.ltcg_rates.ONE_HOUSE_RESIDENCE),
    },
    settings: { ...rs.settings },
  };
}

function route(method: string, path: string, body: unknown): unknown {
  const url = new URL(path, 'http://mock');
  const p = url.pathname;
  const q = url.searchParams;
  let m: RegExpMatchArray | null;

  if (method === 'GET' && p === '/health') return { status: 'ok', db: 'mock' };

  if (method === 'POST' && p === '/calculations/preview') return compute(body as CalculationRequest);

  if (method === 'POST' && p === '/calculations') {
    const req = body as SaveCalculationRequest;
    const result = compute(req.input);
    const id = ++memory.seq;
    const ts = nowIso();
    const row: CalculationDetail = {
      id,
      title: req.title?.trim() || `${ASSET_LABEL[req.input.asset_type]} ${req.input.transfer_date}`,
      memo: req.memo ?? null,
      created_at: ts,
      updated_at: ts,
      input: req.input,
      result: { ...result, calculation_id: id },
    };
    memory.rows.push(row);
    persist();
    return row.result;
  }

  if (method === 'GET' && p === '/calculations') {
    const page = Math.max(1, Number(q.get('page') ?? 1));
    const size = Math.min(100, Math.max(1, Number(q.get('size') ?? 20)));
    const asset = q.get('asset_type');
    const term = q.get('q')?.trim().toLowerCase();
    const filtered = memory.rows
      .filter((r) => !asset || r.input.asset_type === asset)
      .filter((r) => !term || r.title.toLowerCase().includes(term))
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
    return { items: filtered.slice((page - 1) * size, page * size).map(toListItem), page, size, total: filtered.length };
  }

  if ((m = p.match(/^\/calculations\/(\d+)$/))) {
    const id = Number(m[1]);
    if (method === 'GET') return getRow(id);
    if (method === 'PATCH') {
      const row = getRow(id);
      const patch = body as { title?: string; memo?: string | null };
      if (patch.title !== undefined) {
        if (!patch.title.trim()) throw new ApiError(422, 'VALIDATION_ERROR', '입력값을 확인해 주세요.', [{ field: 'title', message: '제목을 입력하세요.' }]);
        row.title = patch.title.trim().slice(0, 100);
      }
      if (patch.memo !== undefined) row.memo = patch.memo;
      row.updated_at = nowIso();
      persist();
      return row;
    }
    if (method === 'DELETE') {
      getRow(id);
      memory = { ...memory, rows: memory.rows.filter((r) => r.id !== id) };
      persist();
      return undefined;
    }
  }

  if (method === 'GET' && p === '/tax-rules') return RULE_SETS.map(({ id, name, effective_from, effective_to }) => ({ id, name, effective_from, effective_to }));
  if (method === 'GET' && p === '/tax-rules/current') return taxRules(q.get('date') || todayIso());

  if (method === 'GET' && p === '/regulated-areas/regions') return REGIONS;
  if (method === 'GET' && p === '/regulated-areas/check') {
    const sido = q.get('sido');
    const sigungu = q.get('sigungu');
    const date = q.get('date') || todayIso();
    const hit = REGULATED_AREAS.find(
      ([s, g, from, to]) => s === sido && g === sigungu && from <= date && (to === null || date < to),
    );
    return hit
      ? { is_regulated: true, designated_date: hit[2], released_date: hit[3] }
      : { is_regulated: false, designated_date: null, released_date: null };
  }

  throw new ApiError(404, 'NOT_FOUND', `목업에 없는 API입니다: ${method} ${p}`);
}

export const mockTransport: Transport = (method, path, body) =>
  new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        // 응답은 깊은 복사해서 호출부가 목업 DB를 직접 바꾸지 못하게 합니다.
        const out = route(method, path, body);
        resolve(out === undefined ? undefined : structuredClone(out));
      } catch (e) {
        reject(e instanceof ApiError ? e : new ApiError(500, 'INTERNAL_ERROR', '일시적인 오류가 발생했습니다.'));
      }
    }, LATENCY_MS);
  });
