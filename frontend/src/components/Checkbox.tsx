import type { ReactNode } from 'react';

export function Checkbox({
  id,
  checked,
  onChange,
  children,
  trailing,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-1">
      <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <input
          id={id}
          type="checkbox"
          className="h-4 w-4 rounded border-border accent-[rgb(var(--primary))]"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        {children}
      </label>
      {trailing}
    </div>
  );
}
