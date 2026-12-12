import { useFormContext } from 'react-hook-form';

import type { CalcFormValues } from './schema';
import { buildSummary } from './summary';

/** 데스크톱(≥1024px) 오른쪽 고정 입력 요약 패널 (front.md §3.1) */
export function SummaryPanel({ onEdit }: { onEdit: (index: number) => void }) {
  const { watch } = useFormContext<CalcFormValues>();
  const sections = buildSummary(watch());

  return (
    <aside aria-label="입력 요약" className="card sticky top-36 hidden p-5 lg:block">
      <h2 className="mb-3 text-sm font-bold text-subtle">입력 요약</h2>
      <div className="space-y-4">
        {sections.map((s) => (
          <div key={s.title}>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-subtle">{s.title}</h3>
              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => onEdit(s.index)}>
                수정
              </button>
            </div>
            <dl className="space-y-1">
              {s.rows.map(([k, val]) => (
                <div key={k} className="flex justify-between gap-3 text-sm">
                  <dt className="shrink-0 text-subtle">{k}</dt>
                  <dd className="num text-right font-medium">{val}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </aside>
  );
}
