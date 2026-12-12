import { useCallback, useEffect, useState } from 'react';

import { KEYS, readString, writeString } from '../lib/storage';

type Theme = 'light' | 'dark';

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/** 시스템 설정을 따르고, 토글하면 localStorage(realtax:theme)에 저장합니다 (front.md §2.1). */
export function useTheme() {
  const [stored, setStored] = useState<Theme | null>(() => {
    const v = readString('local', KEYS.theme);
    return v === 'light' || v === 'dark' ? v : null;
  });
  const [system, setSystem] = useState(systemPrefersDark);
  const isDark = stored ? stored === 'dark' : system;

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = (e: MediaQueryListEvent) => setSystem(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const toggle = useCallback(() => {
    const next: Theme = isDark ? 'light' : 'dark';
    setStored(next);
    writeString('local', KEYS.theme, next);
  }, [isDark]);

  return { isDark, toggle };
}
