import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import { cn } from '../lib/format';

type Kind = 'success' | 'error' | 'info' | 'warn';
interface ToastItem {
  id: number;
  kind: Kind;
  message: string;
  action?: { label: string; onClick: () => void };
}
type ShowToast = (kind: Kind, message: string, action?: ToastItem['action']) => void;

const Ctx = createContext<ShowToast>(() => {});

const ICON = { success: CheckCircle2, error: XCircle, info: Info, warn: AlertTriangle };
const TONE = {
  success: 'text-success',
  error: 'text-danger',
  info: 'text-primary',
  warn: 'text-warn',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const show = useCallback<ShowToast>(
    (kind, message, action) => {
      const id = ++seq.current;
      setItems((xs) => [...xs.slice(-2), { id, kind, message, action }]);
      setTimeout(() => dismiss(id), action ? 8000 : 4000);
    },
    [dismiss],
  );
  const value = useMemo(() => show, [show]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite" role="status">
        {items.map((t) => {
          const Icon = ICON[t.kind];
          return (
            <div key={t.id} className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm shadow-lg">
              <Icon className={cn('h-5 w-5 shrink-0', TONE[t.kind])} aria-hidden />
              <span className="flex-1">{t.message}</span>
              {t.action && (
                <button
                  type="button"
                  className="shrink-0 font-semibold text-primary hover:underline"
                  onClick={() => {
                    t.action?.onClick();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button type="button" className="shrink-0 text-subtle hover:text-fg" onClick={() => dismiss(t.id)} aria-label="알림 닫기">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
