import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { ApiError } from '../../api/client';
import { useCalculation, useDeleteCalculation } from '../../api/hooks';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageLoading } from '../../components/Spinner';
import { useToast } from '../../components/Toast';
import { formatDateTime } from '../../lib/format';
import { ResultView } from '../result/ResultView';

/** /history/:id — 저장된 결과(다시 계산하지 않음) + [이 조건으로 다시 계산] [삭제] (front.md §4.2) */
export function HistoryDetailPage() {
  const id = Number(useParams().id);
  const q = useCalculation(id);
  const del = useDeleteCalculation();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);

  const back = (
    <Link to="/history" className="btn-ghost -ml-3 mb-2">
      <ArrowLeft className="h-4 w-4" aria-hidden /> 목록으로
    </Link>
  );

  if (q.isPending) return <PageLoading />;
  if (q.isError || !q.data) {
    const notFound = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div className="card mx-auto max-w-page p-10 text-center">
        <p className="text-subtle">{notFound || !Number.isFinite(id) ? '삭제되었거나 없는 계산입니다.' : '계산 이력을 불러오지 못했습니다.'}</p>
        <Link to="/history" className="btn-primary mt-4">
          목록으로 이동
        </Link>
      </div>
    );
  }

  const d = q.data;
  return (
    <div className="mx-auto max-w-page">
      {back}
      <h1 className="text-2xl font-bold">{d.title}</h1>
      <p className="num mb-4 mt-1 text-xs text-subtle">
        저장 {formatDateTime(d.created_at)}
        {d.updated_at !== d.created_at && ` · 수정 ${formatDateTime(d.updated_at)}`}
      </p>
      {d.memo && <p className="mb-4 whitespace-pre-wrap rounded-xl bg-muted px-4 py-3 text-sm">{d.memo}</p>}

      <ResultView
        result={d.result}
        meta={`저장 당시 세법: ${d.result.rule_set.name} · 엔진 v${d.result.engine_version}`}
        actions={
          <>
            <button type="button" className="btn-primary" onClick={() => navigate('/?tab=transfer', { state: { prefill: d.input } })}>
              <RotateCcw className="h-4 w-4" aria-hidden /> 이 조건으로 다시 계산
            </button>
            <button type="button" className="btn-secondary text-danger" onClick={() => setConfirm(true)}>
              <Trash2 className="h-4 w-4" aria-hidden /> 삭제
            </button>
          </>
        }
      />

      <ConfirmDialog
        open={confirm}
        title="계산 이력 삭제"
        confirmLabel="삭제"
        danger
        pending={del.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() =>
          del.mutate(id, {
            onSuccess: () => {
              toast('success', '삭제했습니다.');
              navigate('/history', { replace: true });
            },
            onError: () => toast('error', '삭제하지 못했습니다.'),
          })
        }
      >
        이 계산 이력을 삭제할까요? 삭제하면 되돌릴 수 없습니다.
      </ConfirmDialog>
    </div>
  );
}
