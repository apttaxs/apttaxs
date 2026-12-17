/**
 * PWA 서비스 워커(sw.js) 본문 — 빌드할 때 vite.config.ts의 pwaPlugin()이 이 함수로 dist/sw.js를 만듭니다.
 *
 * 운영 빌드는 계산을 모두 브라우저 안에서 하므로(VITE_API_MOCK=true), 한 번 열어 본 뒤에는 인터넷 없이도 계산기가 동작합니다.
 *
 * 캐시 전략
 * - 페이지(HTML): 네트워크 먼저 → 실패하면 캐시. 온라인이면 항상 새 버전을 받습니다.
 * - /assets/* (파일명에 해시가 붙은 JS·CSS): 캐시 먼저. 내용이 바뀌면 파일명이 바뀌므로 안전합니다.
 * - 아이콘·매니페스트 등 나머지 같은 도메인 파일, 글꼴 CDN: 캐시를 바로 쓰고 뒤에서 새로 받아 둡니다.
 * - /api/, sitemap.xml, robots.txt, 다른 도메인(글꼴 CDN 제외), GET 이외 요청: 건드리지 않습니다.
 *
 * 새 버전: 빌드마다 version이 바뀌어 sw.js 내용이 달라지면 브라우저가 새 워커를 설치하고,
 * skipWaiting·clients.claim으로 바로 넘겨받은 뒤 옛 캐시를 지웁니다. 사용자는 다음에 화면을 열 때 새 버전을 봅니다.
 *
 * 이 파일은 Node(빌드)에서도 쓰므로 DOM·React를 import하지 않습니다.
 */

/** 글꼴(Pretendard) CDN — index.html의 stylesheet 주소와 같은 곳 */
export const FONT_ORIGIN = 'https://cdn.jsdelivr.net';

/** public/ 폴더 파일 중 미리 받아 둘 것(번들에 안 잡히므로 직접 나열). og-image는 앱에서 안 쓰므로 제외 */
export const PUBLIC_PRECACHE = [
  '/site.webmanifest',
  '/favicon.ico',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/favicon-96x96.png',
  '/apple-touch-icon.png',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/maskable-icon-512x512.png',
];

/** 빌드 결과 파일 이름(dist 기준) → 미리 받아 둘 주소. 'transfer/index.html' → '/transfer/' */
export function precacheUrl(fileName: string): string | null {
  if (/(^|\/)(sw\.js|sitemap\.xml|robots\.txt)$/.test(fileName) || fileName.endsWith('.map')) return null;
  if (fileName === 'index.html') return '/';
  if (fileName.endsWith('/index.html')) return `/${fileName.slice(0, -'index.html'.length)}`;
  return `/${fileName}`;
}

export function renderServiceWorker(version: string, urls: string[]): string {
  const list = JSON.stringify([...new Set(urls)].sort(), null, 2);
  return `/* RealTax 서비스 워커 — 자동 생성 파일입니다(frontend/src/pwa/serviceWorker.ts). 직접 고치지 마세요. */
const VERSION = ${JSON.stringify(version)};
const CACHE = 'realtax-' + VERSION;
const FONT_CACHE = 'realtax-fonts';
const FONT_ORIGIN = ${JSON.stringify(FONT_ORIGIN)};
const PRECACHE = ${list};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('realtax-') && k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** 주소에 맞는 미리 받아 둔 페이지. /transfer → /transfer/, 그 밖의 화면(/history 등)은 첫 화면(앱 껍데기) */
async function cachedPage(url) {
  const cache = await caches.open(CACHE);
  const path = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
  return (await cache.match(path)) || (await cache.match('/'));
}

async function networkFirstPage(request) {
  try {
    const res = await fetch(request);
    // 서버 오류(5xx)일 때만 캐시로 대신합니다. 301(/transfer → /transfer/)은 그대로 넘깁니다.
    if (res.status < 500) return res;
    return (await cachedPage(new URL(request.url))) || res;
  } catch (err) {
    const cached = await cachedPage(new URL(request.url));
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) (await caches.open(CACHE)).put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request, cacheName, event) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const update = fetch(request)
    .then((res) => {
      if (res.ok || res.type === 'opaque') cache.put(request, res.clone());
      return res;
    })
    .catch(() => cached);
  if (cached) {
    event.waitUntil(update);
    return cached;
  }
  return update;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === FONT_ORIGIN) {
    event.respondWith(staleWhileRevalidate(request, FONT_CACHE, event));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/sitemap.xml' || url.pathname === '/robots.txt') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request, CACHE, event));
  }
});
`;
}
