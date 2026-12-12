import { useEffect } from 'react';
import { useFormContext } from 'react-hook-form';

import { useRegulatedCheck } from '../../api/hooks';
import type { RegulatedCheckResult } from '../../api/types';
import type { CalcFormValues } from './schema';

export interface AutoStatus {
  state: 'idle' | 'loading' | 'auto' | 'manual' | 'error';
  data?: RegulatedCheckResult;
}

/**
 * 조정대상지역 자동 조회 (front.md §3.3)
 * 소재지 + 날짜가 있으면 조회해서 토글을 채우고, 사용자가 직접 바꾼 뒤에는 덮어쓰지 않습니다.
 */
export function useRegulatedAutoFill(kind: 'acq' | 'tr', enabled: boolean): AutoStatus {
  const { watch, setValue } = useFormContext<CalcFormValues>();
  const [sido, sigungu, date, manual] = watch([
    'ui.sido',
    'ui.sigungu',
    kind === 'acq' ? 'acquisition_date' : 'transfer_date',
    kind === 'acq' ? 'ui.regulated_acq_manual' : 'ui.regulated_tr_manual',
  ]);
  const params = enabled && sido && sigungu && date ? { sido, sigungu, date } : {};
  const q = useRegulatedCheck(params);
  const field = kind === 'acq' ? 'is_regulated_at_acquisition' : 'is_regulated_at_transfer';

  useEffect(() => {
    if (q.data && !manual) setValue(field, q.data.is_regulated, { shouldDirty: true });
  }, [q.data, manual, field, setValue]);

  if (manual) return { state: 'manual' };
  if (!enabled || !sido || !sigungu || !date) return { state: 'idle' };
  if (q.isFetching) return { state: 'loading' };
  if (q.isError) return { state: 'error' };
  if (q.data) return { state: 'auto', data: q.data };
  return { state: 'idle' };
}
