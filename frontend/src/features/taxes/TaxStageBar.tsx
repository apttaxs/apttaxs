import { CalendarClock, ChevronRight, HandCoins, KeyRound, type LucideIcon } from 'lucide-react';
import { Fragment } from 'react';

import { useRovingKeys } from '../../components/useRovingKeys';
import { cn } from '../../lib/format';
import { toApproxKorean } from '../../lib/money';
import { STAGES, type TaxStage } from './types';

export const STAGE_INFO: Record<TaxStage, { when: string; label: string; icon: LucideIcon; perYear?: boolean }> = {
  acquisition: { when: '살 때', label: '취득세', icon: KeyRound },
  holding: { when: '갖고 있을 때', label: '보유세', icon: CalendarClock, perYear: true },
  transfer: { when: '팔 때', label: '양도소득세', icon: HandCoins },
};

export const tabId = (s: TaxStage) => `stage-tab-${s}`;
export const panelId = (s: TaxStage) => `stage-panel-${s}`;

/**
 * 취득 → 보유 → 양도 막대바. 각 칸이 탭이며, 계산이 끝난 단계는 금액을 함께 보여줍니다.
 * 키보드: ←/→ 로 이동(roving tabindex).
 */
export function TaxStageBar({
  value,
  onChange,
  amounts,
}: {
  value: TaxStage;
  onChange: (s: TaxStage) => void;
  amounts: Partial<Record<TaxStage, number | null>>;
}) {
  const { refs, onKeyDown, tabIndex } = useRovingKeys(STAGES, value, onChange);
  const activeIndex = STAGES.indexOf(value);

  return (
    <div>
      <div role="tablist" aria-label="세금 단계" className="flex items-stretch rounded-2xl border border-border bg-surface p-1.5 shadow-sm">
        {STAGES.map((s, i) => {
          const { when, label, icon: Icon, perYear } = STAGE_INFO[s];
          const active = s === value;
          const amount = amounts[s];
          return (
            <Fragment key={s}>
              <button
                ref={(el) => {
                  refs.current[i] = el;
                }}
                id={tabId(s)}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={panelId(s)}
                tabIndex={tabIndex(s)}
                onKeyDown={(e) => onKeyDown(e, i)}
                onClick={() => onChange(s)}
                className={cn(
                  'group flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-xl px-2.5 py-2.5 text-left transition-colors sm:px-4 sm:py-3',
                  active ? 'bg-primary text-primary-fg shadow' : 'text-fg hover:bg-muted',
                )}
              >
                <span className={cn('flex items-center gap-1.5 text-[11px] font-medium sm:text-xs', active ? 'text-primary-fg/85' : 'text-subtle')}>
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    <span className="num">{i + 1}</span> · {when}
                  </span>
                </span>
                <span className="text-[15px] font-bold leading-tight sm:text-lg">{label}</span>
                <span className={cn('num truncate text-[11px] sm:text-sm', active ? 'text-primary-fg/90' : amount != null ? 'text-primary' : 'text-subtle')}>
                  {amount != null ? `${toApproxKorean(amount)}${perYear ? '/년' : ''}` : '계산 전'}
                </span>
              </button>
              {i < STAGES.length - 1 && (
                <span aria-hidden className="flex w-4 shrink-0 items-center justify-center text-subtle sm:w-6">
                  <ChevronRight className="h-4 w-4" />
                </span>
              )}
            </Fragment>
          );
        })}
      </div>
      {/* 진행 막대: 현재 단계까지 채움 */}
      <div aria-hidden className="mx-3 mt-2 h-1 overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${((activeIndex + 1) / STAGES.length) * 100}%` }} />
      </div>
    </div>
  );
}
