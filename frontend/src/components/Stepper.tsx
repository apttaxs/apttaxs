import { Check } from 'lucide-react';

import { cn } from '../lib/format';

export interface StepItem {
  id: string;
  label: string;
}

interface Props {
  steps: StepItem[];
  current: number;
  completed: boolean[];
  invalid?: boolean[];
  onSelect: (index: number) => void;
}

/** 진행 표시줄. 원페이지 계산기에서는 섹션 이동 내비게이션으로도 씁니다 (front.md §3.1). */
export function Stepper({ steps, current, completed, invalid = [], onSelect }: Props) {
  return (
    <nav aria-label="입력 단계">
      <ol className="flex items-center">
        {steps.map((s, i) => {
          const done = completed[i];
          const bad = invalid[i];
          const active = i === current;
          return (
            <li key={s.id} className={cn('flex items-center', i < steps.length - 1 && 'flex-1')}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={active ? 'step' : undefined}
                className="group flex shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-1 sm:flex-row sm:gap-2"
              >
                <span
                  className={cn(
                    'num flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors',
                    bad
                      ? 'border-danger bg-danger-soft text-danger'
                      : done
                        ? 'border-primary bg-primary text-primary-fg'
                        : active
                          ? 'border-primary bg-surface text-primary'
                          : 'border-border bg-surface text-subtle group-hover:border-primary/50',
                  )}
                >
                  {done && !bad ? <Check className="h-4 w-4" aria-hidden /> : bad ? '!' : i + 1}
                </span>
                <span className={cn('whitespace-nowrap text-xs font-medium sm:text-sm', active ? 'text-fg' : 'text-subtle')}>
                  {s.label}
                  {bad && <span className="sr-only"> (입력 확인 필요)</span>}
                  {done && !bad && <span className="sr-only"> (완료)</span>}
                </span>
              </button>
              {i < steps.length - 1 && (
                <span aria-hidden className={cn('mx-1 h-0.5 flex-1 rounded sm:mx-2', done ? 'bg-primary' : 'bg-border')} />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
