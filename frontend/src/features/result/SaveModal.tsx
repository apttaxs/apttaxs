import { useEffect, useState } from 'react';

import { Modal } from '../../components/Modal';
import { Spinner } from '../../components/Spinner';

/** 저장 모달: 제목(기본 "{자산종류} {양도일}")과 메모 (front.md §4.2) */
export function SaveModal({
  open,
  defaultTitle,
  pending,
  onClose,
  onSave,
}: {
  open: boolean;
  defaultTitle: string;
  pending: boolean;
  onClose: () => void;
  onSave: (title: string, memo: string) => void;
}) {
  const [title, setTitle] = useState(defaultTitle);
  const [memo, setMemo] = useState('');

  useEffect(() => {
    if (open) {
      setTitle(defaultTitle);
      setMemo('');
    }
  }, [open, defaultTitle]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="계산 결과 저장"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            취소
          </button>
          <button type="submit" form="save-form" className="btn-primary" disabled={pending || !title.trim()}>
            {pending && <Spinner label="저장 중" />}
            저장
          </button>
        </>
      }
    >
      <form
        id="save-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) onSave(title.trim(), memo.trim());
        }}
      >
        <div>
          <label htmlFor="save-title" className="mb-1.5 block text-sm font-semibold">
            제목
          </label>
          <input id="save-title" className="input" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </div>
        <div>
          <label htmlFor="save-memo" className="mb-1.5 block text-sm font-semibold">
            메모 <span className="font-normal text-subtle">(선택)</span>
          </label>
          <textarea id="save-memo" className="input min-h-[90px] resize-y" value={memo} maxLength={1000} onChange={(e) => setMemo(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}
