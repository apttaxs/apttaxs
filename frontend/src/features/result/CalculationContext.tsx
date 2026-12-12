import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { CalculationRequest, CalculationResult } from '../../api/types';
import { KEYS, readJson, removeKey, writeJson } from '../../lib/storage';

/** 방금 계산한 결과 (front.md §9): Context + sessionStorage(realtax:lastResult) */
interface Last {
  input: CalculationRequest;
  result: CalculationResult;
  savedId: number | null;
}

interface Ctx {
  last: Last | null;
  setLast: (input: CalculationRequest, result: CalculationResult) => void;
  markSaved: (id: number) => void;
  clear: () => void;
}

const CalculationCtx = createContext<Ctx | null>(null);

export function CalculationProvider({ children }: { children: ReactNode }) {
  const [last, setState] = useState<Last | null>(() => readJson<Last>('session', KEYS.lastResult));

  const update = useCallback((next: Last | null) => {
    setState(next);
    if (next) writeJson('session', KEYS.lastResult, next);
    else removeKey('session', KEYS.lastResult);
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      last,
      setLast: (input, result) => update({ input, result, savedId: null }),
      markSaved: (id) => last && update({ ...last, savedId: id, result: { ...last.result, calculation_id: id } }),
      clear: () => update(null),
    }),
    [last, update],
  );

  return <CalculationCtx.Provider value={value}>{children}</CalculationCtx.Provider>;
}

export function useLastCalculation(): Ctx {
  const ctx = useContext(CalculationCtx);
  if (!ctx) throw new Error('CalculationProvider가 필요합니다.');
  return ctx;
}
