import { forwardRef, useLayoutEffect, useRef, useState, type ClipboardEvent, type ChangeEvent } from 'react';

import { cn } from '../lib/format';
import { formatNumber, MAX_AMOUNT, parseMoney, toKoreanUnit } from '../lib/money';

interface Props {
  id: string;
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
  placeholder?: string;
  /** 빠른 입력 버튼(+1억, +1천만, +1백만) 표시 */
  quickButtons?: boolean;
  max?: number;
  disabled?: boolean;
}

const QUICK: [string, number][] = [
  ['+1억', 100_000_000],
  ['+1천만', 10_000_000],
  ['+1백만', 1_000_000],
];

/**
 * 금액 입력 (front.md §7.1)
 * - 입력 중 천 단위 쉼표 자동 삽입, 커서 위치 유지(커서 앞 숫자 개수 기준으로 복원)
 * - "15억", "1.5억", "3,000만" 붙여넣기 해석
 * - 폼 값은 항상 정수, 빈 값은 0
 */
export const MoneyInput = forwardRef<HTMLInputElement, Props>(function MoneyInput(
  { id, value, onChange, onBlur, invalid, describedBy, placeholder = '0', quickButtons = false, max = MAX_AMOUNT, disabled },
  outerRef,
) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  const caretDigits = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);
  const display = value ? formatNumber(value) : '';
  const hintId = `${id}-korean`;

  // 쉼표가 들어가거나 빠진 뒤 커서를 "같은 숫자 뒤"로 되돌립니다.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el || caretDigits.current === null || document.activeElement !== el) return;
    let digits = caretDigits.current;
    let pos = 0;
    while (pos < el.value.length && digits > 0) {
      if (/\d/.test(el.value[pos])) digits -= 1;
      pos += 1;
    }
    el.setSelectionRange(pos, pos);
    caretDigits.current = null;
  }, [display]);

  const commit = (n: number) => onChange(Math.min(Math.max(0, Math.floor(n)), max));

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;
    caretDigits.current = raw.slice(0, caret).replace(/\D/g, '').length;
    const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    commit(digits ? Number(digits) : 0);
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!/[조억만천]/.test(text)) return; // 일반 숫자는 기본 동작(handleChange)으로 처리
    e.preventDefault();
    caretDigits.current = Number.MAX_SAFE_INTEGER;
    commit(parseMoney(text));
  };

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            ref={(el) => {
              innerRef.current = el;
              if (typeof outerRef === 'function') outerRef(el);
              else if (outerRef) outerRef.current = el;
            }}
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className="input num pr-9 text-right"
            value={display}
            placeholder={placeholder}
            onChange={handleChange}
            onPaste={handlePaste}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              onBlur?.();
            }}
            aria-invalid={invalid || undefined}
            aria-describedby={[hintId, describedBy].filter(Boolean).join(' ')}
            disabled={disabled}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-subtle">원</span>
        </div>
      </div>
      <div className="mt-1 flex min-h-[1.5rem] flex-wrap items-center justify-between gap-2">
        <p id={hintId} className={cn('num text-xs text-subtle', focused && value > 0 && 'text-primary')} aria-live="polite">
          {value > 0 ? toKoreanUnit(value) : ''}
        </p>
        {quickButtons && !disabled && (
          <div className="flex gap-1">
            {QUICK.map(([label, amount]) => (
              <button
                key={label}
                type="button"
                className="rounded-md border border-border px-2 py-0.5 text-xs text-subtle hover:bg-muted hover:text-fg"
                onClick={() => commit(value + amount)}
              >
                {label}
              </button>
            ))}
            {value > 0 && (
              <button type="button" className="rounded-md px-2 py-0.5 text-xs text-subtle hover:bg-muted hover:text-fg" onClick={() => commit(0)}>
                지우기
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
