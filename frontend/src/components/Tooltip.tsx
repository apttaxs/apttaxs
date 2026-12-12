import { Info } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const WIDTH = 256; // w-64
const GAP = 6;
const MARGIN = 16;

/**
 * ⓘ 도움말. 마우스 오버·키보드 포커스·클릭(모바일)으로 열리고 Esc로 닫힙니다 (front.md §7).
 * `trigger`를 주면 아이콘 대신 그 내용(예: 표의 항목 이름) 전체가 도움말 버튼이 됩니다.
 * 말풍선은 body에 포털로 띄워 overflow가 있는 표·카드 안에서도 잘리지 않습니다.
 */
export function Tooltip({ children, label = '도움말', trigger }: { children: ReactNode; label?: string; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(MARGIN, Math.min(r.left, vw - WIDTH - MARGIN));
    const tipH = tipRef.current?.offsetHeight ?? 0;
    const below = r.bottom + GAP;
    const top = tipH && below + tipH > vh - MARGIN && r.top - GAP - tipH > MARGIN ? r.top - GAP - tipH : below;
    setPos((p) => (p && p.top === top && p.left === left ? p : { top, left }));
  });

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !tipRef.current?.contains(t)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setPos(null);
  }, [open]);

  return (
    <span ref={ref} className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className={
          trigger
            ? 'inline-flex items-center gap-1 rounded text-left decoration-subtle/60 decoration-dotted underline-offset-4 hover:text-primary hover:underline'
            : 'rounded-full p-0.5 text-subtle hover:text-primary'
        }
        aria-label={trigger ? undefined : label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger}
        <Info className={trigger ? 'h-3.5 w-3.5 shrink-0 text-subtle' : 'h-4 w-4'} aria-hidden />
      </button>
      {open &&
        createPortal(
          <span
            ref={tipRef}
            id={id}
            role="tooltip"
            style={{ position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: WIDTH, maxWidth: `calc(100vw - ${MARGIN * 2}px)` }}
            className="z-50 block rounded-lg border border-border bg-surface p-3 text-left text-xs font-normal leading-relaxed text-fg shadow-lg"
          >
            {children}
          </span>,
          document.body,
        )}
    </span>
  );
}
