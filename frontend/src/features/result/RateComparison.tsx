import { CheckCircle2 } from 'lucide-react';

import type { RateCandidate } from '../../api/types';
import { cn } from '../../lib/format';
import { formatWon } from '../../lib/money';

/** 세율 비교 카드 — 후보가 2개 이상일 때만 표시 (front.md §4.2) */
export function RateComparison({ candidates }: { candidates: RateCandidate[] }) {
  if (candidates.length < 2) return null;
  return (
    <section aria-labelledby="rate-cmp-title" className="card p-5">
      <h2 id="rate-cmp-title" className="text-base font-bold">
        세율 비교
      </h2>
      <p className="mt-1 text-xs text-subtle">해당하는 세율로 각각 계산해서 세액이 더 큰 쪽을 적용합니다.</p>
      <ul className="mt-3 divide-y divide-border">
        {candidates.map((c) => (
          <li key={c.rate_type} className={cn('flex items-center justify-between gap-3 py-2.5 text-sm', c.applied && 'font-semibold')}>
            <span>{c.label}</span>
            <span className="flex items-center gap-2">
              <span className="num">{formatWon(c.tax)}</span>
              {c.applied ? (
                <span className="badge bg-primary text-primary-fg">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> 적용
                </span>
              ) : (
                <span className="badge invisible" aria-hidden>
                  적용
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
