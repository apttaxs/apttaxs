import { Check, Pencil, Printer, Save } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ApiError } from '../../api/client';
import { useSaveCalculation } from '../../api/hooks';
import type { CalculationRequest } from '../../api/types';
import { useToast } from '../../components/Toast';
import { labelOf } from '../../lib/labels';
import { useLastCalculation } from './CalculationContext';
import { SaveModal } from './SaveModal';

/** 결과 상단 버튼: [저장] [조건 수정] [인쇄] (front.md §4.2) */
export function ResultActions({ input, onEdit }: { input: CalculationRequest; onEdit: () => void }) {
  const { last, markSaved } = useLastCalculation();
  const save = useSaveCalculation();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const savedId = last?.savedId ?? null;

  return (
    <>
      {savedId ? (
        <button type="button" className="btn-secondary" onClick={() => navigate(`/history/${savedId}`)}>
          <Check className="h-4 w-4 text-success" aria-hidden /> 저장됨 · 이력에서 보기
        </button>
      ) : (
        <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
          <Save className="h-4 w-4" aria-hidden /> 저장
        </button>
      )}
      <button type="button" className="btn-secondary" onClick={onEdit}>
        <Pencil className="h-4 w-4" aria-hidden /> 조건 수정
      </button>
      <button type="button" className="btn-secondary" onClick={() => window.print()}>
        <Printer className="h-4 w-4" aria-hidden /> 인쇄
      </button>

      <SaveModal
        open={open}
        pending={save.isPending}
        defaultTitle={`${labelOf('AssetType', input.asset_type)} ${input.transfer_date}`}
        onClose={() => setOpen(false)}
        onSave={(title, memo) =>
          save.mutate(
            { title, memo: memo || null, input },
            {
              onSuccess: (res) => {
                setOpen(false);
                if (res.calculation_id) {
                  markSaved(res.calculation_id);
                  const id = res.calculation_id;
                  toast('success', '계산 결과를 저장했습니다.', { label: '이력에서 보기', onClick: () => navigate(`/history/${id}`) });
                }
              },
              onError: (e) =>
                toast('error', e instanceof ApiError && e.isNetwork ? e.message : '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'),
            },
          )
        }
      />
    </>
  );
}
