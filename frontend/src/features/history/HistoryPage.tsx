import { Calculator, ChevronLeft, ChevronRight, MoreHorizontal, Pencil, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { useCalculations, useDeleteCalculation, useUpdateCalculation } from '../../api/hooks';
import type { AssetType, CalculationListItem } from '../../api/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageLoading } from '../../components/Spinner';
import { useToast } from '../../components/Toast';
import { useDebounce } from '../../hooks/useDebounce';
import { formatDateTime } from '../../lib/format';
import { ASSET_TYPES, labelOf } from '../../lib/labels';
import { formatWon } from '../../lib/money';

const SIZE = 20;

function TaxCell({ item }: { item: CalculationListItem }) {
  return item.is_tax_exempt ? <span className="badge bg-success-soft text-success">비과세</span> : <span className="num font-semibold">{formatWon(item.total_tax)}</span>;
}

/** 행 메뉴(⋯): 제목 수정(인라인), 삭제(확인 다이얼로그) */
function RowMenu({ onRename, onDelete }: { onRename: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e instanceof PointerEvent && ref.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const pick = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    fn();
  };
  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="btn-ghost p-1.5" aria-label="더보기" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-lg border border-border bg-surface py-1 text-sm shadow-lg">
          <button role="menuitem" type="button" className="flex w-full items-center gap-2 px-3 py-2 hover:bg-muted" onClick={pick(onRename)} autoFocus>
            <Pencil className="h-4 w-4" aria-hidden /> 제목 수정
          </button>
          <button role="menuitem" type="button" className="flex w-full items-center gap-2 px-3 py-2 text-danger hover:bg-muted" onClick={pick(onDelete)}>
            <Trash2 className="h-4 w-4" aria-hidden /> 삭제
          </button>
        </div>
      )}
    </div>
  );
}

function InlineTitle({ item, editing, onDone }: { item: CalculationListItem; editing: boolean; onDone: () => void }) {
  const update = useUpdateCalculation();
  const toast = useToast();
  const [value, setValue] = useState(item.title);
  useEffect(() => setValue(item.title), [item.title, editing]);
  if (!editing) return <span className="font-medium">{item.title}</span>;
  const commit = () => {
    const t = value.trim();
    if (!t || t === item.title) return onDone();
    update.mutate({ id: item.id, patch: { title: t } }, { onSuccess: onDone, onError: () => toast('error', '제목을 바꾸지 못했습니다.') });
  };
  return (
    <form
      onClick={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        commit();
      }}
    >
      <label className="sr-only" htmlFor={`title-${item.id}`}>
        제목
      </label>
      <input
        id={`title-${item.id}`}
        className="input py-1.5"
        value={value}
        maxLength={100}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Escape' && onDone()}
      />
    </form>
  );
}

/** /history — 계산 이력 목록 (front.md §5) */
export function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const assetType = (params.get('asset_type') ?? '') as AssetType | '';
  const [q, setQ] = useState(params.get('q') ?? '');
  const debouncedQ = useDebounce(q, 300);
  const navigate = useNavigate();
  const toast = useToast();
  const del = useDeleteCalculation();
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<CalculationListItem | null>(null);

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('q') ?? '') !== debouncedQ) setParam({ q: debouncedQ || null, page: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const list = useCalculations({ page, size: SIZE, asset_type: assetType || undefined, q: debouncedQ || undefined });
  const data = list.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / SIZE)) : 1;
  const filtered = Boolean(assetType || debouncedQ);
  const open = (id: number) => editing !== id && navigate(`/history/${id}`);

  return (
    <div className="mx-auto max-w-page">
      <h1 className="mb-4 text-2xl font-bold">계산 이력</h1>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="filter-asset">
          자산 종류
        </label>
        <select id="filter-asset" className="input sm:w-44" value={assetType} onChange={(e) => setParam({ asset_type: e.target.value || null, page: null })}>
          <option value="">전체 자산</option>
          {ASSET_TYPES.map((t) => (
            <option key={t} value={t}>
              {labelOf('AssetType', t)}
            </option>
          ))}
        </select>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
          <label className="sr-only" htmlFor="filter-q">
            제목 검색
          </label>
          <input id="filter-q" type="search" className="input pl-9" placeholder="제목 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {list.isPending ? (
        <PageLoading />
      ) : list.isError ? (
        <div className="card p-8 text-center text-sm text-subtle">
          이력을 불러오지 못했습니다.
          <button type="button" className="btn-secondary ml-2" onClick={() => list.refetch()}>
            다시 시도
          </button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-subtle">{filtered ? '조건에 맞는 계산이 없습니다.' : '저장한 계산이 없습니다.'}</p>
          {!filtered && (
            <Link to="/?tab=transfer" className="btn-primary mt-4">
              <Calculator className="h-4 w-4" aria-hidden /> 계산하러 가기
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* 데스크톱: 표 */}
          <div className="card hidden overflow-visible md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-subtle">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">제목</th>
                  <th scope="col" className="px-4 py-3 font-semibold">자산</th>
                  <th scope="col" className="px-4 py-3 font-semibold">양도일</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">양도가액</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">총 세액</th>
                  <th scope="col" className="px-4 py-3 font-semibold">저장일</th>
                  <th scope="col" className="w-12 px-2 py-3"><span className="sr-only">메뉴</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={it.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-muted/60" onClick={() => open(it.id)}>
                    <td className="px-4 py-3">
                      {editing === it.id ? (
                        <InlineTitle item={it} editing onDone={() => setEditing(null)} />
                      ) : (
                        <Link to={`/history/${it.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                          {it.title}
                        </Link>
                      )}
                    </td>
                    <td className="px-4 py-3 text-subtle">{labelOf('AssetType', it.asset_type)}</td>
                    <td className="num px-4 py-3">{it.transfer_date}</td>
                    <td className="num px-4 py-3 text-right">{formatWon(it.transfer_price)}</td>
                    <td className="px-4 py-3 text-right"><TaxCell item={it} /></td>
                    <td className="num px-4 py-3 text-xs text-subtle">{formatDateTime(it.created_at)}</td>
                    <td className="px-2 py-3">
                      <RowMenu onRename={() => setEditing(it.id)} onDelete={() => setDeleting(it)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 모바일: 카드 */}
          <ul className="space-y-2 md:hidden">
            {data.items.map((it) => (
              <li key={it.id} className="card cursor-pointer p-4" onClick={() => open(it.id)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {editing === it.id ? (
                      <InlineTitle item={it} editing onDone={() => setEditing(null)} />
                    ) : (
                      <Link to={`/history/${it.id}`} className="font-semibold" onClick={(e) => e.stopPropagation()}>
                        {it.title}
                      </Link>
                    )}
                    <p className="num mt-0.5 text-xs text-subtle">
                      {labelOf('AssetType', it.asset_type)} · 양도 {it.transfer_date} · {formatWon(it.transfer_price)}
                    </p>
                  </div>
                  <RowMenu onRename={() => setEditing(it.id)} onDelete={() => setDeleting(it)} />
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="num text-xs text-subtle">{formatDateTime(it.created_at)}</span>
                  <TaxCell item={it} />
                </div>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <nav aria-label="페이지" className="mt-4 flex items-center justify-center gap-2">
              <button type="button" className="btn-secondary p-2" disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })} aria-label="이전 페이지">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <span className="num text-sm" aria-current="page">
                {page} / {totalPages}
              </span>
              <button type="button" className="btn-secondary p-2" disabled={page >= totalPages} onClick={() => setParam({ page: String(page + 1) })} aria-label="다음 페이지">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </nav>
          )}
          <p className="num mt-2 text-center text-xs text-subtle">전체 {data.total}건</p>
        </>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="계산 이력 삭제"
        confirmLabel="삭제"
        danger
        pending={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          del.mutate(deleting.id, {
            onSuccess: () => {
              toast('success', '삭제했습니다.');
              setDeleting(null);
            },
            onError: () => toast('error', '삭제하지 못했습니다.'),
          })
        }
      >
        <strong className="text-fg">{deleting?.title}</strong> 을(를) 삭제할까요? 삭제하면 되돌릴 수 없습니다.
      </ConfirmDialog>
    </div>
  );
}
