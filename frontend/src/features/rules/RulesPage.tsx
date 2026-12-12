import { ExternalLink } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { useTaxRules } from '../../api/hooks';
import type { TaxRulesResponse } from '../../api/types';
import { DateInput } from '../../components/DateInput';
import { PageLoading } from '../../components/Spinner';
import { cn, formatPercent } from '../../lib/format';
import { formatNumber, formatWon, toKoreanUnit } from '../../lib/money';
import { todayIso } from '../../lib/period';

const TABS = ['기본세율', '단기·중과세율', '장기보유특별공제', '기준값'] as const;

const GROUP_LABEL = { HOUSING: '주택·조합원입주권', PRESALE_RIGHT: '분양권', GENERAL: '토지·건물' };
const SURCHARGE_LABEL = { MULTI_HOUSE_2: '조정대상지역 2주택', MULTI_HOUSE_3: '조정대상지역 3주택 이상', NON_BUSINESS_LAND: '비사업용 토지' };
const SETTING_LABEL: Record<string, [string, (v: number | string | boolean) => string]> = {
  HIGH_PRICE_THRESHOLD: ['고가주택 기준 양도가액', (v) => toKoreanUnit(Number(v))],
  BASIC_DEDUCTION: ['양도소득 기본공제(연)', (v) => formatWon(Number(v))],
  LOCAL_TAX_RATE: ['지방소득세율(산출세액 대비)', (v) => formatPercent(String(v))],
  UNREGISTERED_RATE: ['미등기 양도 세율', (v) => formatPercent(String(v))],
  ONE_HOUSE_MIN_HOLDING_YEARS: ['1세대1주택 비과세 보유요건', (v) => `${v}년 이상`],
  ONE_HOUSE_MIN_RESIDENCE_YEARS: ['조정대상지역 취득 주택 거주요건', (v) => `${v}년 이상`],
  RESIDENCE_REQUIREMENT_FROM: ['거주요건 적용 취득일', (v) => `${v} 이후 취득분`],
  ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS: ['1주택 장특공 특례 최소 거주', (v) => `${v}년 이상`],
  TEMP_TWO_HOUSE_DISPOSAL_YEARS: ['일시적 2주택 처분기한', (v) => `신규 취득 후 ${v}년`],
  TEMP_TWO_HOUSE_MIN_GAP_YEARS: ['일시적 2주택 신규 취득 최소 간격', (v) => `종전 취득 후 ${v}년`],
  LTCG_MIN_HOLDING_YEARS: ['장기보유특별공제 최소 보유', (v) => `${v}년 이상`],
};

const range = (min: number, max: number | null, unit: string) => (max === null ? `${min}${unit} 이상` : `${min}${unit} 이상 ~ ${max}${unit} 미만`);

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="mb-2 text-left text-sm font-bold">{caption}</caption>
        <thead className="border-b border-border text-xs text-subtle">
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={cn('px-3 py-2 font-semibold', i === 0 ? 'text-left' : 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border last:border-0">
              {r.map((c, j) => (
                <td key={j} className={cn('num px-3 py-2', j === 0 ? 'text-left' : 'text-right')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabBody({ tab, d }: { tab: number; d: TaxRulesResponse }) {
  if (tab === 0)
    return (
      <Table
        caption="양도소득세 기본 누진세율"
        head={['과세표준', '세율', '누진공제']}
        rows={d.brackets.map((b) => [
          b.upper_bound === null ? `${toKoreanUnit(b.lower_bound)} 초과` : b.lower_bound === 0 ? `${toKoreanUnit(b.upper_bound)} 이하` : `${toKoreanUnit(b.lower_bound)} 초과 ~ ${toKoreanUnit(b.upper_bound)} 이하`,
          formatPercent(b.rate),
          formatWon(b.progressive_deduction),
        ])}
      />
    );
  if (tab === 1)
    return (
      <div className="space-y-8">
        <Table
          caption="단기보유 세율"
          head={['자산', '보유기간', '세율']}
          rows={d.short_term_rates.map((s) => [GROUP_LABEL[s.asset_group], range(s.min_months, s.max_months, '개월'), formatPercent(s.rate)])}
        />
        <Table
          caption="중과세율 (기본세율에 가산)"
          head={['대상', '가산세율', '상태']}
          rows={d.surcharges.map((s) => [
            <span key="l">
              {SURCHARGE_LABEL[s.code]}
              {s.exclude_ltcg_deduction && <span className="ml-1 text-xs text-subtle">(장특공 배제)</span>}
            </span>,
            `+${formatPercent(s.additional_rate)}p`,
            s.suspended ? (
              <span key="b" className="badge bg-warn-soft text-warn">
                한시 배제 중 (~{s.suspended_to})
              </span>
            ) : (
              <span key="b" className="badge bg-danger-soft text-danger">
                적용
              </span>
            ),
          ])}
        />
      </div>
    );
  if (tab === 2) {
    const holding = d.ltcg_rates.ONE_HOUSE_HOLDING;
    const residence = d.ltcg_rates.ONE_HOUSE_RESIDENCE;
    const years = Array.from(new Set([...holding, ...residence].map((r) => r.min_years))).sort((a, b) => a - b);
    const find = (rows: typeof holding, y: number) => rows.find((r) => r.min_years === y);
    return (
      <div className="space-y-8">
        <Table
          caption="일반 공제율 (보유기간 기준, 최대 30%)"
          head={['보유기간', '공제율']}
          rows={d.ltcg_rates.GENERAL.map((r) => [range(r.min_years, r.max_years, '년'), formatPercent(r.rate)])}
        />
        <div>
          <Table
            caption="1세대1주택 공제율 (보유 + 거주, 최대 80%)"
            head={['기간', '보유분', '거주분']}
            rows={years.map((y) => {
              const h = find(holding, y);
              const r = find(residence, y);
              const label = (h ?? r) && range(y, (h ?? r)!.max_years, '년');
              return [label, h ? formatPercent(h.rate) : '-', r ? `${formatPercent(r.rate)}${y === 2 ? '*' : ''}` : '-'];
            })}
          />
          <p className="mt-2 text-xs text-subtle">* 거주 2년 이상 3년 미만(8%)은 보유기간 3년 이상일 때만 적용합니다. 1세대1주택 고가주택이고 2년 이상 거주한 경우에 적용합니다.</p>
        </div>
      </div>
    );
  }
  return (
    <dl className="divide-y divide-border">
      {Object.entries(d.settings).map(([k, v]) => {
        const [label, fmt] = SETTING_LABEL[k] ?? [k, (x: unknown) => (typeof x === 'number' ? formatNumber(x) : String(x))];
        return (
          <div key={k} className="flex justify-between gap-4 py-3 text-sm">
            <dt className="text-subtle">{label}</dt>
            <dd className="num text-right font-semibold">{fmt(v)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** /rules — 기준일에 적용되는 세율·공제율 안내 (front.md §6) */
export function RulesPage() {
  const [date, setDate] = useState(todayIso());
  const [tab, setTab] = useState(0);
  const q = useTaxRules(date);
  const base = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    const next = (i + delta + TABS.length) % TABS.length;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="mx-auto max-w-page">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold">세율 안내</h1>
          <p className="mt-1 text-sm text-subtle">기준일(양도일)에 적용되는 세율과 공제율입니다.</p>
        </div>
        <div className="sm:w-48">
          <label htmlFor="rules-date" className="mb-1 block text-xs font-semibold text-subtle">
            기준일
          </label>
          <DateInput id="rules-date" value={date} onChange={(v) => v && setDate(v)} />
        </div>
      </div>

      <div className="card">
        <div role="tablist" aria-label="세율 종류" className="flex overflow-x-auto border-b border-border px-2">
          {TABS.map((t, i) => (
            <button
              key={t}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              id={`${base}-tab-${i}`}
              role="tab"
              type="button"
              aria-selected={tab === i}
              aria-controls={`${base}-panel`}
              tabIndex={tab === i ? 0 : -1}
              onClick={() => setTab(i)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                '-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition-colors',
                tab === i ? 'border-primary text-primary' : 'border-transparent text-subtle hover:text-fg',
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <div id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-tab-${tab}`} className="p-4 sm:p-6">
          {q.isPending ? (
            <PageLoading />
          ) : q.isError || !q.data ? (
            <p className="py-10 text-center text-sm text-subtle">해당 날짜에 적용할 세법 데이터가 없습니다.</p>
          ) : (
            <TabBody tab={tab} d={q.data} />
          )}
        </div>
      </div>

      {q.data && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-xs text-subtle">
          <span>
            적용 규칙: <strong className="text-fg">{q.data.rule_set.name}</strong> · 시행 {q.data.rule_set.effective_from}
            {q.data.rule_set.effective_to ? ` ~ ${q.data.rule_set.effective_to}` : ' ~ 현재'}
          </span>
          {q.data.rule_set.source_url && (
            <a href={q.data.rule_set.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">
              근거 법령 <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
        </p>
      )}
    </div>
  );
}
