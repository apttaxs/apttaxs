import { cn } from '../lib/format';
import { useRovingKeys } from './useRovingKeys';

/** 세그먼트 버튼(라디오 그룹) */
export function SegmentedControl<T extends string>({
  labelledBy,
  options,
  value,
  onChange,
}: {
  labelledBy: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const values = options.map((o) => o.value);
  const { refs, onKeyDown, tabIndex } = useRovingKeys(values, value, onChange);
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-flow-col auto-cols-fr rounded-lg bg-muted p-1">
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
              'rounded-md px-2 py-2 text-sm font-medium transition-colors',
              active ? 'bg-surface text-fg shadow-sm' : 'text-subtle hover:text-fg',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
