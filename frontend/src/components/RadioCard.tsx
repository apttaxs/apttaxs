import type { ReactNode } from 'react';

import { cn } from '../lib/format';
import { useRovingKeys } from './useRovingKeys';

/** 카드형 라디오 그룹 */
export interface RadioCardOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
}

export function RadioCardGroup<T extends string>({
  labelledBy,
  options,
  value,
  onChange,
}: {
  labelledBy: string;
  options: RadioCardOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const values = options.map((o) => o.value);
  const { refs, onKeyDown, tabIndex } = useRovingKeys(values, value, onChange);
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={tabIndex(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors',
              active ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-border bg-surface hover:bg-muted',
            )}
          >
            <span className={cn('text-subtle', active && 'text-primary')}>{o.icon}</span>
            <span className="text-sm font-semibold">{o.label}</span>
            {o.description && <span className="text-xs leading-snug text-subtle">{o.description}</span>}
          </button>
        );
      })}
    </div>
  );
}
