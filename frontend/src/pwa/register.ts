/**
 * 서비스 워커 등록(운영 빌드에서만). sw.js는 빌드 때 vite.config.ts의 pwaPlugin()이 만듭니다.
 * 개발 서버에서는 등록하지 않습니다 — 캐시 때문에 고친 화면이 안 바뀌는 일을 막기 위해서입니다.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 등록 실패(사설 모드 등)해도 사이트는 그대로 동작합니다.
    });
  });
}
