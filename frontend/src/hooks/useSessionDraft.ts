import { useEffect } from 'react';
import type { FieldValues, UseFormWatch } from 'react-hook-form';

import { writeJson } from '../lib/storage';

/** 작성 중인 폼 값을 sessionStorage에 자동 저장합니다(새로고침 대비, front.md §3.1). */
export function useSessionDraft<T extends FieldValues>(key: string, watch: UseFormWatch<T>, delay = 400) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = watch((values) => {
      clearTimeout(timer);
      timer = setTimeout(() => writeJson('session', key, values), delay);
    });
    return () => {
      clearTimeout(timer);
      sub.unsubscribe();
    };
  }, [key, watch, delay]);
}
