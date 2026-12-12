import { Calculator, Pencil } from 'lucide-react';
import { forwardRef } from 'react';
import { useFormContext } from 'react-hook-form';

import { Spinner } from '../../../components/Spinner';
import type { CalcFormValues } from '../schema';
import { Section } from '../Section';
import { buildSummary } from '../summary';

/**
 * ④ 확인 (front.md §3.1). 섹션별 표 + [수정] + [계산하기].
 * 데스크톱에서는 오른쪽 요약 패널이 같은 정보를 보여주므로 표는 모바일·태블릿에서만 표시합니다.
 */
export const ReviewStep = forwardRef<HTMLHeadingElement, { index: number; pending: boolean; onEdit: (i: number) => void; onReset: () => void }>(
  function ReviewStep({ index, pending, onEdit, onReset }, ref) {
    const { watch } = useFormContext<CalcFormValues>();
    const sections = buildSummary(watch());

    return (
      <Section ref={ref} index={index} id="section-review" title="확인 및 계산">
        <div className="space-y-4 lg:hidden">
          {sections.map((s) => (
            <div key={s.title} className="rounded-xl border border-border">
              <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <h3 className="text-sm font-semibold">{s.title}</h3>
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => onEdit(s.index)}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> 수정
                </button>
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {s.rows.map(([k, v]) => (
                    <tr key={k} className="border-b border-border last:border-0">
                      <th scope="row" className="w-2/5 px-4 py-2 text-left font-normal text-subtle">
                        {k}
                      </th>
                      <td className="num px-4 py-2 text-right font-medium">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        <p className="hidden text-sm text-subtle lg:block">오른쪽 입력 요약을 확인한 뒤 계산하세요.</p>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={onReset}>
            처음부터 다시 입력
          </button>
          <button type="submit" className="btn-primary px-8 py-3 text-base" disabled={pending} aria-busy={pending}>
            {pending ? <Spinner label="계산 중" /> : <Calculator className="h-5 w-5" aria-hidden />}
            {pending ? '계산 중…' : '계산하기'}
          </button>
        </div>
      </Section>
    );
  },
);
