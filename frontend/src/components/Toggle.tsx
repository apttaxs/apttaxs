import type { ReactNode } from 'react';

import { cn } from '../lib/format';

/** 스위치 토글 (role=switch). React Hook Form Controller와 연동하는 제어 컴포넌트 */
interface ToggleProps {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  describedBy?: string;
}

export function Toggle({ id, checked, onChange, label, description, trailing, describedBy }: ToggleProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <label htmlFor={id} className="cursor-pointer text-sm font-semibold">
            {label}
          </label>
          {trailing}
        </div>
        {description && <p className="mt-0.5 text-xs text-subtle">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={describedBy}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
          checked ? 'bg-primary' : 'bg-border',
        )}
      >
        <span className="sr-only">{checked ? '켜짐' : '꺼짐'}</span>
        <span
          aria-hidden
          className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5' : 'translate-x-0.5')}
        />
      </button>
    </div>
  );
}
