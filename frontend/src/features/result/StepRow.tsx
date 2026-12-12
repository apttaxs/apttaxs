import { ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';

import type { CalcStep } from '../../api/types';
import { cn } from '../../lib/format';
import { formatWon } from '../../lib/money';

/** 차감 단계 code 목록만 프론트 상수로 둡니다 (front.md §4.2). */
export const DEDUCT_CODES = new Set(['LTCG_DEDUCTION', 'BASIC_DEDUCTION']);

/** 계산 과정 한 줄(펼침/접힘). 인쇄할 때는 항상 펼친 상태로 보입니다. */
export function StepRow({ step, order, badge }: { step: CalcStep; order: number; badge?: string }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const deduct = DEDUCT_CODES.has(step.code);
  const expandable = Boolean(step.formula || step.note);
  const amount = step.amount === null ? null : `${deduct && step.amount !== 0 ? '−' : ''}${formatWon(step.amount)}`;
  const total = step.code === 'TOTAL';

  const head = (
    <>
      <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-subtle">{order}</span>
      <span className={cn('flex-1 text-left text-sm', total ? 'font-bold' : 'font-medium')}>
        {step.title}
        {badge && <span className="badge ml-2 bg-primary-soft text-primary">{badge}</span>}
      </span>
      {amount !== null ? (
        <span className={cn('num text-right text-sm', deduct ? 'font-semibold text-deduct' : 'font-semibold', total && 'text-base text-primary')}>
          {deduct && <span className="sr-only">차감 </span>}
          {amount}
        </span>
      ) : (
        <span className="text-xs text-subtle">{step.code === 'EXEMPTION' ? '판정' : ''}</span>
      )}
      {expandable && <ChevronRight className={cn('no-print h-4 w-4 shrink-0 text-subtle transition-transform', open && 'rotate-90')} aria-hidden />}
    </>
  );

  return (
    <li className={cn('border-b border-border last:border-0', total && 'bg-primary-soft/40')}>
      {expandable ? (
        <button
          type="button"
          className="flex w-full items-center gap-3 px-4 py-3 hover:bg-muted/60"
          aria-expanded={open}
          aria-controls={detailId}
          onClick={() => setOpen((v) => !v)}
          data-code={step.code}
        >
          {head}
        </button>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3" data-code={step.code}>
          {head}
          <span className="w-4" aria-hidden />
        </div>
      )}
      {expandable && (
        <div id={detailId} className={cn('space-y-1 px-4 pb-3 text-xs leading-relaxed text-subtle', open ? 'block' : 'hidden print:block')} style={{ paddingLeft: '3.25rem' }}>
          {step.formula && <p className="num break-words">{step.formula}</p>}
          {step.note && <p className="break-words text-fg/80">{step.note}</p>}
        </div>
      )}
    </li>
  );
}
