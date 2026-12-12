import type { ReactNode } from 'react';

import { AlertCircle } from 'lucide-react';
import { Tooltip } from './Tooltip';

interface Props {
  id: string;
  label: ReactNode;
  tooltip?: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** 라벨을 <label> 대신 <span>으로(그룹 컨트롤용, id는 aria-labelledby로 사용) */
  asGroup?: boolean;
  children: ReactNode;
  className?: string;
}

/** 라벨·툴팁·도움말·오류 메시지를 묶는 래퍼. 오류는 `${id}-error`로 aria-describedby 연결 (front.md §10.1) */
export function Field({ id, label, tooltip, hint, error, asGroup, children, className }: Props) {
  const Label = asGroup ? 'span' : 'label';
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center gap-1">
        <Label {...(asGroup ? { id: `${id}-label` } : { htmlFor: id })} className="text-sm font-semibold text-fg">
          {label}
        </Label>
        {tooltip && <Tooltip label={typeof label === 'string' ? `${label} 도움말` : '도움말'}>{tooltip}</Tooltip>}
      </div>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-subtle">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}

export const errorId = (id: string, error?: string) => (error ? `${id}-error` : undefined);
