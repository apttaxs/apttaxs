import { useCallback, useEffect, useState } from 'react';

/** 크롬·엣지·삼성 인터넷이 주는 설치 이벤트(표준 타입에 아직 없음) */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** 이미 홈 화면 앱으로 실행 중인지 */
export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** 아이폰·아이패드 사파리: 설치 이벤트가 없어 '공유 → 홈 화면에 추가'를 안내해야 함 */
export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/**
 * '앱 설치' 버튼 상태.
 * - mode 'prompt': 브라우저 설치 창을 띄울 수 있음(안드로이드·PC 크롬 등)
 * - mode 'ios': 아이폰 사파리 — 직접 '홈 화면에 추가' 안내
 * - null: 이미 설치됨이거나 설치할 수 없는 브라우저 → 버튼 숨김
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandalone());

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const mode: 'prompt' | 'ios' | null = installed ? null : deferred ? 'prompt' : isIos() ? 'ios' : null;

  const install = useCallback(async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === 'accepted') setInstalled(true);
  }, [deferred]);

  return { mode, install };
}
