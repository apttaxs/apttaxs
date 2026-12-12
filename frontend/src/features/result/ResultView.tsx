import { AlertTriangle, BadgeCheck, Flame, Timer, FileWarning, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

import type { CalculationResult } from '../../api/types';
import { AmountText } from '../../components/AmountText';
import { formatPercent, formatPercentValue } from '../../lib/format';
import { formatWon } from '../../lib/money';
import { RateComparison } from './RateComparison';
import { StepRow } from './StepRow';

function StatusBadges({ r }: { r: CalculationResult }) {
  const s = r.summary;
  const badges: { icon: ReactNode; text: string; cls: string }[] = [];
  if (s.exemption_type === 'ONE_HOUSE_FULL')
    badges.push({ icon: <ShieldCheck className="h-3.5 w-3.5" />, text: '1세대1주택 비과세', cls: 'bg-success-soft text-success' });
  if (s.exemption_type === 'ONE_HOUSE_HIGH_PRICE')
    badges.push({ icon: <BadgeCheck className="h-3.5 w-3.5" />, text: '1세대1주택 고가주택 (12억 초과분 과세)', cls: 'bg-primary-soft text-primary' });
  if (s.applied_rate_type === 'PROGRESSIVE_SURCHARGE')
    badges.push({ icon: <Flame className="h-3.5 w-3.5" />, text: '중과세율 적용', cls: 'bg-danger-soft text-danger' });
  if (s.applied_rate_type === 'SHORT_TERM')
    badges.push({ icon: <Timer className="h-3.5 w-3.5" />, text: '단기보유 세율 적용', cls: 'bg-warn-soft text-warn' });
  if (s.applied_rate_type === 'UNREGISTERED')
    badges.push({ icon: <FileWarning className="h-3.5 w-3.5" />, text: '미등기 세율 적용', cls: 'bg-danger-soft text-danger' });
  if (s.transfer_gain <= 0) badges.push({ icon: <AlertTriangle className="h-3.5 w-3.5" />, text: '양도차손', cls: 'bg-muted text-subtle' });
  if (!badges.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {badges.map((b) => (
        <span key={b.text} className={`badge px-3 py-1 text-sm ${b.cls}`}>
          <span aria-hidden>{b.icon}</span>
          {b.text}
        </span>
      ))}
    </div>
  );
}

/**
 * 결과 표시 — /result, 원페이지 계산기 하단, /history/:id 가 함께 사용합니다 (front.md §4).
 * steps는 응답 순서 그대로 렌더링하고 단계 이름·순서를 하드코딩하지 않습니다.
 */
export function ResultView({ result, actions, meta }: { result: CalculationResult; actions?: ReactNode; meta?: ReactNode }) {
  const s = result.summary;
  const exemptStep = result.steps.find((x) => x.code === 'EXEMPTION');
  const appliedLabel = result.rate_comparison.find((c) => c.applied)?.label;
  const badgeFor = (code: string) =>
    code === 'LTCG_DEDUCTION' ? formatPercent(s.ltcg_deduction_rate) : code === 'RATE_DECISION' ? appliedLabel : undefined;

  return (
    <div className="space-y-4">
      <section aria-labelledby="total-title" className="card overflow-hidden">
        <div className="p-5 sm:p-6">
          <h2 id="total-title" className="text-sm font-semibold text-subtle">
            총 납부 예상 세액
          </h2>
          {s.is_tax_exempt ? (
            <>
              <p className="mt-1 text-[32px] font-extrabold leading-tight text-success sm:text-4xl">비과세 · 납부할 세액 0원</p>
              {exemptStep?.note && <p className="mt-2 text-sm text-subtle">{exemptStep.note}</p>}
            </>
          ) : (
            <>
              <p className="mt-1 text-[32px] font-extrabold leading-tight sm:text-4xl" aria-live="polite">
                <AmountText value={s.total_tax} approx />
              </p>
              <p className="num mt-2 text-sm text-subtle">
                양도소득세 {formatWon(s.capital_gains_tax)} + 지방소득세 {formatWon(s.local_income_tax)}
              </p>
            </>
          )}
          <p className="num mt-1 text-sm text-subtle">
            실효세율 {formatPercentValue(s.effective_tax_rate)} · 예정신고 기한 <strong className="text-fg">{s.filing_deadline}</strong>
          </p>
          {actions && <div className="no-print mt-5 flex flex-wrap gap-2">{actions}</div>}
        </div>
        {meta && <div className="border-t border-border bg-muted/50 px-5 py-2 text-xs text-subtle sm:px-6">{meta}</div>}
      </section>

      <StatusBadges r={result} />

      <section aria-labelledby="steps-title" className="card">
        <h2 id="steps-title" className="border-b border-border px-5 py-4 text-base font-bold">
          계산 과정
        </h2>
        <ol>
          {result.steps.map((st, i) => (
            <StepRow key={`${st.code}-${i}`} step={st} order={i + 1} badge={badgeFor(st.code)} />
          ))}
        </ol>
      </section>

      <RateComparison candidates={result.rate_comparison} />

      {result.warnings.length > 0 && (
        <section aria-labelledby="warn-title" className="card border-warn/30 bg-warn-soft p-5">
          <h2 id="warn-title" className="flex items-center gap-1.5 text-base font-bold text-warn">
            <AlertTriangle className="h-4 w-4" aria-hidden /> 참고 사항
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-fg">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="rounded-xl bg-muted px-4 py-3 text-xs leading-relaxed text-subtle">{result.disclaimer}</p>
    </div>
  );
}
