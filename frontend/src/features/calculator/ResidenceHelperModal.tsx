import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { DateInput } from '../../components/DateInput';
import { Modal } from '../../components/Modal';
import { formatMonths, monthsBetween } from '../../lib/period';

interface Range {
  key: number;
  from: string | null;
  to: string | null;
}

/** 거주기간 계산 도우미: 전입일·전출일 여러 구간을 합산해서 개월 수로 돌려줍니다 (front.md §3.1 ③). */
export function ResidenceHelperModal({
  open,
  onClose,
  onApply,
  defaultTo,
}: {
  open: boolean;
  onClose: () => void;
  onApply: (months: number) => void;
  defaultTo: string | null;
}) {
  const [ranges, setRanges] = useState<Range[]>([{ key: 1, from: null, to: defaultTo }]);
  const months = ranges.map((r) => monthsBetween(r.from, r.to));
  const total = months.reduce<number>((a, m) => a + (m ?? 0), 0);
  const update = (key: number, patch: Partial<Range>) => setRanges((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="거주기간 계산 도우미"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={total === 0}
            onClick={() => {
              onApply(total);
              onClose();
            }}
          >
            {formatMonths(total)} 적용
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-subtle">주민등록 초본의 전입일·전출일을 구간별로 입력하세요. 이사 나갔다가 다시 들어온 경우 구간을 추가합니다.</p>
      <ul className="space-y-3">
        {ranges.map((r, i) => (
          <li key={r.key} className="rounded-xl border border-border p-3">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold">
              <span>구간 {i + 1}</span>
              <span className="num text-subtle">{months[i] !== null ? formatMonths(months[i] as number) : '-'}</span>
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
              <label className="sr-only" htmlFor={`res-from-${r.key}`}>
                구간 {i + 1} 전입일
              </label>
              <DateInput id={`res-from-${r.key}`} value={r.from} onChange={(v) => update(r.key, { from: v })} />
              <span className="text-subtle" aria-hidden>
                ~
              </span>
              <label className="sr-only" htmlFor={`res-to-${r.key}`}>
                구간 {i + 1} 전출일
              </label>
              <DateInput id={`res-to-${r.key}`} value={r.to} onChange={(v) => update(r.key, { to: v })} />
              <button
                type="button"
                className="btn-ghost p-2"
                aria-label={`구간 ${i + 1} 삭제`}
                disabled={ranges.length === 1}
                onClick={() => setRanges((rs) => rs.filter((x) => x.key !== r.key))}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn-ghost mt-3"
        onClick={() => setRanges((rs) => [...rs, { key: Math.max(...rs.map((x) => x.key)) + 1, from: null, to: null }])}
      >
        <Plus className="h-4 w-4" aria-hidden /> 구간 추가
      </button>
      <p className="num mt-4 text-right text-sm">
        합계 <strong className="text-base text-primary">{formatMonths(total)}</strong> ({total}개월)
      </p>
    </Modal>
  );
}
