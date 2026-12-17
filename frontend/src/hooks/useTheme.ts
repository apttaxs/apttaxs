import { useCallback, useEffect, useState } from 'react';

import { KEYS, readString, writeString } from '../lib/storage';

type Theme = 'light' | 'dark';

/** 헤더 배경색(index.css --surface)과 같은 값 */
export const THEME_COLOR = { light: '#ffffff', dark: '#161b23' };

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
    // 휴대폰 상태 표시줄·주소창 색도 화면 테마(헤더 색)에 맞춥니다(index.html의 theme-color 두 줄 모두).
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', isDark ? THEME_COLOR.dark : THEME_COLOR.light));
  }, [isDark]);

  const toggle = useCallback(() => {
    const next: Theme = isDark ? 'light' : 'dark';
    setStored(next);
    writeString('local', KEYS.theme, next);
  }, [isDark]);

  return { isDark, toggle };
}
