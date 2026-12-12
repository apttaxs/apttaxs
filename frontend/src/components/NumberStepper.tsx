import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

/** 숫자 스테퍼(−/+) */
export function NumberStepper({
  id,
  value,
  onChange,
  min,
  max,
  suffix,
  describedBy,
}: {
  id: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  suffix?: string;
  describedBy?: string;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const set = (v: number) => onChange(clamp(v));
  // 입력 중에는 글자를 그대로 두고(예: '6' → '65'), 범위 보정은 칸을 벗어날 때 한다
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = parseInt(draft, 10);
    const next = Number.isNaN(n) ? value : clamp(n);
    setDraft(String(next));
    if (next !== value) onChange(next);
  };
  return (
    <div className="inline-flex items-center rounded-lg border border-border bg-surface">
      <button type="button" className="p-2.5 text-subtle hover:text-fg disabled:opacity-40" onClick={() => set(value - 1)} disabled={value <= min} aria-label="1 줄이기">
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        className="num w-12 bg-transparent text-center text-base font-semibold focus:outline-none"
        value={draft}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9]/g, '').slice(0, String(max).length);
          setDraft(t);
          const n = parseInt(t, 10);
          if (!Number.isNaN(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          else if (e.key === 'ArrowUp') { e.preventDefault(); set(value + 1); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); set(value - 1); }
        }}
        aria-describedby={describedBy}
      />
      {suffix && <span className="pr-1 text-sm text-subtle">{suffix}</span>}
      <button type="button" className="p-2.5 text-subtle hover:text-fg disabled:opacity-40" onClick={() => set(value + 1)} disabled={value >= max} aria-label="1 늘리기">
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
