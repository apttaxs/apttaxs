import { forwardRef } from 'react';

interface Props {
  id: string;
  value: string | null;
  onChange: (value: string | null) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
  min?: string;
  max?: string;
}

/** 네이티브 <input type="date"> 기반, 값은 'YYYY-MM-DD' 문자열(빈 값은 null) */
export const DateInput = forwardRef<HTMLInputElement, Props>(function DateInput(
  { id, value, onChange, onBlur, invalid, describedBy, min, max },
  ref,
) {
  return (
    <input
      ref={ref}
      id={id}
      type="date"
      className="input num"
      value={value ?? ''}
      min={min}
      max={max ?? '2100-12-31'}
      onChange={(e) => onChange(e.target.value || null)}
      onBlur={onBlur}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
    />
  );
});
