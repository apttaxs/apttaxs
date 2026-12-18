import { useEffect, useState, type ChangeEvent } from 'react';

import { cn } from '../lib/format';
import { MAX_AMOUNT, toKoreanUnit } from '../lib/money';

const EOK = 100_000_000;

interface Props {
  id: string;
  /** 원 단위 값 */
  value: number;
  onChange: (won: number) => void;
  describedBy?: string;
  /** 빠른 입력 버튼(+10억, +1억, +1천만) 표시 */
  quickButtons?: boolean;
  max?: number;
  /** 입력 단위: 'eok' 억 원(기본, 소수 넷째 자리까지) / 'man' 만 원(정수) — 필요경비처럼 천만 원 단위 금액용 */
  unit?: 'eok' | 'man';
  /** 0원일 때 빈칸 대신 '0'을 보여 줌(선택 항목의 기본값이 0임을 알림) */
  showZero?: boolean;
}

const UNITS = {
  eok: {
    size: EOK,
    decimals: 4,
    suffix: '억 원',
    placeholder: '예) 60',
    hint: '억 단위로 입력하세요. 예) 12.5 → 12억 5,000만 원',
    quick: [['+10억', 10 * EOK], ['+1억', EOK], ['+1천만', 10_000_000]] as [string, number][],
  },
  man: {
    size: 10_000,
    decimals: 0,
    suffix: '만 원',
    placeholder: '예) 2000',
    hint: '만 원 단위로 입력하세요. 예) 2000 → 2,000만 원',
    quick: [['+1천만', 10_000_000], ['+100만', 1_000_000]] as [string, number][],
  },
};

/** 원 → 입력 단위 표시 문자열(억이면 소수 넷째 자리 = 만 원까지) */
const toUnitText = (won: number, size: number) => (won ? String(Math.round((won / size) * 10_000) / 10_000) : '');

/**
 * 억 원(또는 만 원) 단위 금액 입력. 억: "60" → 60억 원, "12.5" → 12억 5,000만 원 / 만: "2000" → 2,000만 원.
 * 값은 원 단위 정수로 주고받고, 만 원 단위까지 받습니다.
 */
export function EokInput({ id, value, onChange, describedBy, quickButtons = false, max = MAX_AMOUNT, unit = 'eok', showZero = false }: Props) {
  const U = UNITS[unit];
  const toEokText = (won: number) => (won === 0 && showZero ? '0' : toUnitText(won, U.size));
  const [text, setText] = useState(() => toEokText(value));
  const hintId = `${id}-korean`;

  // 바깥에서 값이 바뀌면(빠른 버튼·초기화 등) 입력칸을 맞춥니다. 입력 중인 "12." 같은 문자열은 유지.
  useEffect(() => {
    setText((t) => (Math.round((Number(t) || 0) * U.size) === value ? t : toEokText(value)));
  }, [value]);

  const commit = (won: number) => onChange(Math.min(Math.max(0, Math.round(won / 10_000) * 10_000), max));

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    // 숫자와 소수점 하나만, 소수는 넷째 자리까지
    let t = e.target.value.replace(U.decimals ? /[^\d.]/g : /\D/g, '');
    const dot = t.indexOf('.');
    if (dot >= 0) t = t.slice(0, dot + 1) + t.slice(dot + 1).replace(/\./g, '').slice(0, U.decimals);
    t = t.replace(/^0+(?=\d)/, '');
    setText(t);
    commit((Number(t) || 0) * U.size);
  };

  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode={U.decimals ? 'decimal' : 'numeric'}
          autoComplete="off"
          className="input num pr-12 text-right"
          value={text}
          placeholder={U.placeholder}
          onChange={handleChange}
          onBlur={() => setText(toEokText(value))}
          aria-describedby={[hintId, describedBy].filter(Boolean).join(' ')}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-subtle">{U.suffix}</span>
      </div>
      <div className="mt-1 flex min-h-[1.5rem] flex-wrap items-center justify-between gap-2">
        <p id={hintId} className="num text-xs text-subtle" aria-live="polite">
          {value > 0 ? toKoreanUnit(value) : U.hint}
        </p>
        {quickButtons && (
          <div className="flex gap-1">
            {U.quick.map(([label, amount]) => (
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
              <button type="button" className={cn('rounded-md px-2 py-0.5 text-xs text-subtle hover:bg-muted hover:text-fg')} onClick={() => commit(0)}>
                지우기
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
