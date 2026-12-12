import { forwardRef, type ReactNode } from 'react';

/** 원페이지 계산기의 섹션 카드. 제목(h2)은 섹션 이동 시 포커스를 받습니다(front.md §10.1). */
export const Section = forwardRef<HTMLHeadingElement, { index: number; id: string; title: string; description?: string; children: ReactNode }>(
  function Section({ index, id, title, description, children }, ref) {
    return (
      <section id={id} aria-labelledby={`${id}-title`} className="card scroll-mt-32 p-5 sm:p-6">
        <header className="mb-5">
          <h2 ref={ref} id={`${id}-title`} tabIndex={-1} className="flex items-center gap-2 text-lg font-bold focus:outline-none">
            <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">{index + 1}</span>
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-subtle">{description}</p>}
        </header>
        <div className="space-y-6">{children}</div>
      </section>
    );
  },
);

export function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'info' | 'danger'; children: ReactNode }) {
  const cls =
    tone === 'danger'
      ? 'border-danger/30 bg-danger-soft text-danger'
      : tone === 'info'
        ? 'border-primary/20 bg-primary-soft text-fg'
        : 'border-warn/30 bg-warn-soft text-warn';
  return (
    <div role="note" className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${cls}`}>
      <span aria-hidden className="mt-px">{tone === 'info' ? 'ℹ️' : '⚠️'}</span>
      <div>{children}</div>
    </div>
  );
}
