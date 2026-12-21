import { useState, type ReactNode } from 'react';

import { Tooltip } from '../../components/Tooltip';
import { cn } from '../../lib/format';

/**
 * 보유세·양도세 공용 "계산식 표".
 * 위에는 공식(항목 칩), 아래에는 공식을 한 줄씩 펼친 표를 두고, 열마다 다른 상황(연도·보유기간)을 나란히 비교합니다.
 * 첫 번째 열이 기준이며, 기준과 값이 다른 칸은 노란색으로 표시합니다.
 */

/** 1234567 → "123만", 123456789 → "1억 2,346만" (만 원 반올림) */
export function shortWon(n: number): string {
  const abs = Math.abs(n);
  if (abs === 0) return '0원';
  if (abs < 10_000) return `${abs.toLocaleString('ko-KR')}원`;
  const v = Math.round(abs / 10_000);
  const eok = Math.floor(v / 10_000);
  const man = v % 10_000;
  return [eok ? `${eok.toLocaleString('ko-KR')}억` : '', man ? `${man.toLocaleString('ko-KR')}만` : ''].filter(Boolean).join(' ');
}

/** 식 안에서 쓰는 정확한 금액: 176000000 → "1억 7,600만", 3645000 → "364만 5,000" */
export function exactWon(n: number): string {
  const a = Math.abs(Math.round(n));
  if (a === 0) return '0';
  const eok = Math.floor(a / 100_000_000);
  const man = Math.floor((a % 100_000_000) / 10_000);
  const rest = a % 10_000;
  return [eok ? `${eok.toLocaleString('ko-KR')}억` : '', man ? `${man.toLocaleString('ko-KR')}만` : '', rest ? rest.toLocaleString('ko-KR') : ''].filter(Boolean).join(' ');
}

export type Op = '' | '−' | '×' | '=' | '+';
export type Tone = 'primary' | 'deduct' | 'subtle';

export interface FormulaRow<R> {
  /** 위 공식의 항목과 연결하는 키 */
  id: string;
  group: number;
  op: Op;
  label: string;
  /** 셀 값 */
  value: (r: R) => ReactNode;
  /** 셀 아래 작은 설명 */
  sub?: (r: R) => ReactNode;
  /** 기준 열과 비교할 값 — 다르면 노란색 */
  key?: (r: R) => number;
  strong?: boolean;
  /** 모든 열이 0이면 줄을 숨김 */
  hideIfZero?: (r: R) => number;
  /** 수식 핵심 요소(굵게) */
  core?: boolean;
  /** 이 계산의 핵심 줄 — 배경색으로 강조 */
  emphasis?: boolean;
  /** 항목 이름에 마우스를 올리면 보이는 쉬운 설명 */
  help: ReactNode;
}

export interface FormulaGroup {
  title: string;
  tone: Tone;
}

export interface FormulaColumn {
  title: ReactNode;
  badge: string;
  /** 노란 배지(개편안 등 바뀌는 열) */
  highlight?: boolean;
}

const BAR: Record<Tone, string> = { primary: 'border-l-primary', deduct: 'border-l-deduct', subtle: 'border-l-subtle' };
const BADGE: Record<Tone, string> = { primary: 'bg-primary text-primary-fg', deduct: 'bg-deduct text-surface', subtle: 'bg-subtle text-surface' };
const ACTIVE = 'shadow-[inset_0_0_0_9999px_rgb(var(--primary)/0.14)]';
const RING = 'ring-2 ring-primary ring-offset-1 ring-offset-surface';

/** 공식 ↔ 표 연결: 마우스를 올린 쪽과 짝이 되는 쪽을 함께 강조 */
export interface Link {
  active: string[];
  set: (ids: string[]) => void;
}

const hover = (link: Link, rows: string[]) => ({ onMouseEnter: () => link.set(rows), onMouseLeave: () => link.set([]) });

/** 공식 안의 한 항목. rows는 이 항목에 해당하는 표의 줄 id */
export function Term({ children, hi, rows, link }: { children: ReactNode; hi?: boolean; rows: string[]; link: Link }) {
  const on = rows.some((id) => link.active.includes(id));
  return (
    <span
      {...hover(link, rows)}
      className={cn(
        'cursor-help rounded-md px-1.5 py-0.5 font-semibold transition-shadow',
        hi ? 'bg-warn-soft text-fg' : 'bg-primary-soft text-primary',
        on && RING,
      )}
    >
      {children}
    </span>
  );
}

/** 공식 줄 머리(① 과세표준 =) */
export function StepHead({ tone, children, rows, link }: { tone: Tone; children: ReactNode; rows: string[]; link: Link }) {
  const on = rows.some((id) => link.active.includes(id));
  return (
    <span {...hover(link, rows)} className={cn('cursor-help rounded-md px-1.5 py-0.5 font-bold', BADGE[tone], on && RING)}>
      {children}
    </span>
  );
}

/** 공식 안에서 여러 항목을 점선으로 묶고 표의 한 줄(row)과 연결 */
export function TermBox({ children, row, link, title }: { children: ReactNode; row: string; link: Link; title?: string }) {
  return (
    <span
      {...hover(link, [row])}
      title={title}
      className={cn(
        'inline-flex cursor-help items-center gap-x-1.5 rounded-lg border border-dashed border-border px-1 py-0.5',
        link.active.includes(row) && 'border-primary bg-primary-soft/40',
      )}
    >
      {children}
    </span>
  );
}

/** 공식 한 줄 */
export function FormulaLine({ children, first }: { children: ReactNode; first?: boolean }) {
  return <p className={cn(first ? 'mt-3' : 'mt-2', 'flex flex-wrap items-center gap-x-1.5 gap-y-2 text-sm sm:text-base')}>{children}</p>;
}

/** 공식 영역(제목 + 공식 줄 + 안내). 표 없이 단독으로도 씁니다(입력 전·상세 계산기). */
export function FormulaHeader({
  title,
  formula,
  guide,
  changedNote,
  link,
  border = true,
}: {
  title: string;
  formula: (link: Link) => ReactNode;
  guide?: ReactNode;
  changedNote?: string;
  /** 없으면 공식 안에서만 서로 강조 */
  link?: Link;
  border?: boolean;
}) {
  const [active, setActive] = useState<string[]>([]);
  const l = link ?? { active, set: setActive };
  return (
    <div className={cn('px-4 py-4 sm:px-5', border && 'border-b border-border')}>
      <h3 className="text-sm font-semibold text-subtle">{title}</h3>
      {formula(l)}
      {guide}
      {changedNote && (
        <p className="mt-2 text-xs text-subtle">
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-warn-soft align-middle ring-1 ring-warn/40" />
          {changedNote}
        </p>
      )}
    </div>
  );
}

function Delta({ cur, base }: { cur: number; base: number }) {
  const d = cur - base;
  if (d === 0) return <span className="text-subtle">변동 없음</span>;
  const up = d > 0;
  return (
    <span className={up ? 'text-danger' : 'text-success'}>
      {up ? '▲' : '▼'} {shortWon(d)}
      {base > 0 && <span className="ml-1 font-medium">({up ? '+' : '−'}{Math.abs(Math.round((d / base) * 100))}%)</span>}
    </span>
  );
}

interface Props<R> {
  /** 영역 이름(스크린리더·테스트용) */
  label: string;
  title: string;
  /** 공식 영역. link로 Term·StepHead를 표와 연결 */
  formula: (link: Link) => ReactNode;
  /** 공식 아래 안내 문구 */
  guide?: ReactNode;
  results: R[];
  columns: FormulaColumn[];
  rows: FormulaRow<R>[];
  groups: Record<number, FormulaGroup>;
  total: {
    label: string;
    help: ReactNode;
    value: (r: R) => number;
    format?: (n: number) => string;
    /** 총액 바로 아래 '└ 재산세 / └ 종부세'처럼 무엇이 합쳐졌는지 보여 주는 줄 */
    parts?: { label: string; help: ReactNode; value: (r: R) => ReactNode; sub?: (r: R) => ReactNode }[];
  };
  /** 첫 열 대비 증감 줄(열이 하나면 생략) */
  delta?: { label: string; help: ReactNode; baseText: string };
  notes: ReactNode[];
  /** 노란 칸 설명 */
  changedNote?: string;
  /** 총액·증감 줄을 표 맨 위(열 제목 바로 아래)에 둠 — 스크롤 없이 바로 비교 */
  totalOnTop?: boolean;
}

export function FormulaTable<R>({ label, title, formula, guide, results, columns, rows: allRows, groups, total, delta, notes, changedNote, totalOnTop }: Props<R>) {
  const base = results[0];
  const rows = allRows.filter((row) => !row.hideIfZero || results.some((r) => row.hideIfZero!(r) > 0));
  const cell = (i: number) => cn('px-1.5 py-2 text-right sm:px-3', i === 0 && 'bg-muted/50');
  const [active, setActive] = useState<string[]>([]);
  const link: Link = { active, set: setActive };

  const totalRows = (
    <>
      <tr className={cn('bg-primary-soft/40', totalOnTop ? 'border-b-2 border-border' : 'border-t-2 border-border')}>
        <th scope="row" className="px-3 py-3 text-left font-bold">
          {!totalOnTop && <span className="num mr-1.5 inline-block w-3 text-center text-subtle">=</span>}
          <Tooltip trigger={total.label}>{total.help}</Tooltip>
        </th>
        {results.map((r, ci) => (
          <td key={ci} className="num break-keep px-1.5 py-3 text-right text-[12.5px] font-extrabold leading-tight tracking-tight sm:px-3 sm:text-lg sm:tracking-normal">
            {(total.format ?? shortWon)(total.value(r))}
          </td>
        ))}
      </tr>
      {total.parts?.map((part) => (
        <tr key={part.label} className="bg-primary-soft/20">
          <th scope="row" className="py-1.5 pl-6 pr-3 text-left text-xs font-medium text-subtle">
            <span className="mr-1" aria-hidden>
              └
            </span>
            <Tooltip trigger={part.label}>{part.help}</Tooltip>
          </th>
          {results.map((r, ci) => {
            const sub = part.sub?.(r);
            return (
              <td key={ci} className="num px-1.5 py-1.5 text-right text-xs font-semibold sm:px-3 sm:text-sm">
                {part.value(r)}
                {sub && <span className="block text-[11px] font-normal leading-tight text-subtle">{sub}</span>}
              </td>
            );
          })}
        </tr>
      ))}
      {delta && (
        <tr className={cn(totalOnTop && 'border-b-2 border-border')}>
          <th scope="row" className="px-3 py-2 text-left text-xs font-medium text-subtle">
            <Tooltip trigger={delta.label}>{delta.help}</Tooltip>
          </th>
          {results.map((r, ci) => (
            <td key={ci} className={cn(cell(ci), 'num text-xs font-semibold')}>
              {ci === 0 ? <span className="text-subtle">{delta.baseText}</span> : <Delta cur={total.value(r)} base={total.value(base)} />}
            </td>
          ))}
        </tr>
      )}
    </>
  );

  return (
    <section aria-label={label} className="card overflow-hidden">
      <FormulaHeader title={title} formula={formula} guide={guide} changedNote={changedNote} link={link} />

      <div className="overflow-x-auto">
        <table className="w-full min-w-[340px] table-fixed text-sm">
          <colgroup>
            <col className="w-[30%] sm:w-[34%]" />
            {columns.map((_, i) => (
              <col key={i} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-subtle">
                <span className="sr-only">항목</span>
              </th>
              {columns.map((c, i) => (
                <th key={i} scope="col" className={cn(cell(i), 'align-bottom')}>
                  <span className="num block font-bold">{c.title}</span>
                  <span className={cn('badge mt-0.5 text-[10px]', c.highlight ? 'bg-warn-soft text-warn' : 'bg-muted text-subtle')}>{c.badge}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {totalOnTop && totalRows}
            {rows.map((row, i) => {
              const on = active.includes(row.id);
              const first = i === 0 || rows[i - 1].group !== row.group;
              const g = groups[row.group];
              return [
                first && (
                  <tr key={`g${row.group}`} className="bg-muted/40">
                    <td colSpan={columns.length + 1} className={cn('border-l-4 px-3 py-1.5 text-left text-xs font-bold text-subtle', BAR[g.tone])}>
                      {g.title}
                    </td>
                  </tr>
                ),
                <tr key={row.id} onMouseEnter={() => setActive([row.id])} onMouseLeave={() => setActive([])} className={cn(row.strong && 'font-semibold', row.emphasis && 'bg-primary-soft/60')}>
                  <th scope="row" className={cn('border-l-4 px-3 py-2 text-left font-medium', BAR[g.tone], row.emphasis && 'text-primary', on && ACTIVE)}>
                    <span className="num mr-1.5 inline-block w-3 text-center text-subtle">{row.op}</span>
                    <Tooltip trigger={<span className={cn(row.core && 'font-semibold', row.strong && 'font-bold')}>{row.label}</span>}>{row.help}</Tooltip>
                  </th>
                  {results.map((r, ci) => {
                    const changed = row.key && ci !== 0 && row.key(r) !== row.key(base);
                    const sub = row.sub?.(r);
                    return (
                      <td key={ci} className={cn(cell(ci), changed && 'bg-warn-soft', on && ACTIVE)}>
                        <span className="num">{row.value(r)}</span>
                        {sub && <span className="block text-[11px] font-normal leading-tight text-subtle">{sub}</span>}
                      </td>
                    );
                  })}
                </tr>,
              ];
            })}
            {!totalOnTop && totalRows}
          </tbody>
        </table>
      </div>

      <ul className="space-y-1 border-t border-border px-4 py-3 text-xs text-subtle sm:px-5">
        {notes.map((n, i) => (
          <li key={i}>· {n}</li>
        ))}
      </ul>
    </section>
  );
}
