import { Info } from 'lucide-react';
import type { ReactNode } from 'react';

import { AmountText } from '../../components/AmountText';
import { cn } from '../../lib/format';
import { formatWon } from '../../lib/money';
import type { TaxLine } from './types';

/** 취득세·보유세 결과 카드: 합계 + 세목별 내역 + 참고 사항 */
export function TaxBreakdown({
  title,
  total,
  totalSuffix,
  badge,
  lines,
  notes,
  empty,
}: {
  title: string;
  total: number;
  totalSuffix?: string;
  badge?: ReactNode;
  lines: TaxLine[];
  notes: string[];
  /** 입력이 비어 있을 때 안내 */
  empty?: string;
}) {
  return (
    <section aria-label={title} className="card overflow-hidden lg:sticky lg:top-20">
      <div className="border-b border-border bg-primary-soft/60 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-subtle">{title}</h3>
          {badge}
        </div>
        {empty ? (
          <p className="mt-2 text-sm text-subtle">{empty}</p>
        ) : (
          <p className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl" aria-live="polite">
            <AmountText value={total} />
            {totalSuffix && <span className="ml-1 text-base font-semibold text-subtle">{totalSuffix}</span>}
          </p>
        )}
      </div>
      {!empty && (
        <>
          <dl className="divide-y divide-border">
            {lines.map((l) => (
              <div key={l.label} className={cn('px-5 py-3', l.info && 'bg-muted/50')}>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className={cn('text-sm font-semibold', l.info && 'font-medium text-subtle')}>
                    {l.label}
                    {l.rate && <span className="num ml-1.5 text-xs font-medium text-subtle">{l.rate}</span>}
                  </dt>
                  <dd className={cn('num shrink-0 text-sm font-semibold', l.minus && 'text-deduct', l.info && 'font-medium text-subtle')}>
                    {l.minus && l.amount ? '−' : ''}
                    {formatWon(l.amount)}
                  </dd>
                </div>
                {l.note && <p className="mt-0.5 text-xs text-subtle">{l.note}</p>}
              </div>
            ))}
          </dl>
          {notes.length > 0 && (
            <ul className="space-y-1.5 border-t border-border px-5 py-3 text-xs text-subtle">
              {notes.map((n) => (
                <li key={n} className="flex items-start gap-1.5">
                  <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                  {n}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
