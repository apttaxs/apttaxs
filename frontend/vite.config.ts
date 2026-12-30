/// <reference types="vitest" />
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { PUBLIC_PRECACHE, precacheUrl, renderServiceWorker } from './src/pwa/serviceWorker';
import { renderBody } from './src/seo/guide';
import { metaFor, NOT_FOUND, PUBLIC_PAGES, renderHead, renderSitemap } from './src/seo/pages';

// @types/node 없이 process.cwd()만 쓰기 위한 최소 선언
declare const process: { cwd(): string };

const SEO_START = '<!--seo:start-->';
const SEO_END = '<!--seo:end-->';

/**
 * SEO 빌드 플러그인 (설정 값은 src/seo/pages.ts 한 곳).
 * 1) index.html의 <!--seo-head-->를 홈 메타태그로 채웁니다(개발 서버 포함).
 * 2) 빌드 후 공개 페이지마다 dist/<경로>/index.html을 만들어 그 페이지의 메타태그를 HTML에 직접 넣습니다.
 *    → JS를 실행하지 않는 크롤러(네이버 일부·카카오톡·페이스북 미리보기)도 페이지별 제목·설명을 읽습니다.
 *    nginx의 try_files $uri $uri/ =404 가 /transfer 요청에 dist/transfer/index.html을 돌려줍니다.
 *    본문(<div id="root">)에도 큰 제목·설명·예시 표를 미리 넣습니다(src/seo/guide.ts, 화면에 보이는 글과 같음).
 *    없는 주소용 dist/404.html도 만듭니다(noindex, 광고 코드 없음). nginx의 error_page 404가 돌려줍니다.
 * 3) dist/sitemap.xml 생성(lastmod = 빌드한 날, KST).
 */
function seoPlugin(): Plugin {
  return {
    name: 'realtax-seo',
    enforce: 'post',
    transformIndexHtml(html) {
      return html.replace('<!--seo-head-->', `${SEO_START}\n    ${renderHead(metaFor('/'))}\n    ${SEO_END}`);
    },
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (!index || index.type !== 'asset') return;
      const base = String(index.source);
      const root = '<div id="root"></div>';
      if (!base.includes(root)) this.error('index.html에서 <div id="root"></div>를 찾지 못해 본문을 넣을 수 없습니다.');
      const withBody = (html: string, page: (typeof PUBLIC_PAGES)[number]) => html.replace(root, () => `<div id="root">${renderBody(page)}</div>`);
      index.source = withBody(base, metaFor('/'));
      const block = new RegExp(`${SEO_START}[\\s\\S]*?${SEO_END}`);
      for (const page of [...PUBLIC_PAGES, NOT_FOUND]) {
        if (page.path === '/') continue;
        const source = withBody(base.replace(block, () => `${SEO_START}\n    ${renderHead(page)}\n    ${SEO_END}`), page);
        this.emitFile({ type: 'asset', fileName: page === NOT_FOUND ? '404.html' : `${page.path.slice(1)}/index.html`, source });
      }
      const kst = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap(kst) });
    },
  };
}

/**
 * PWA 빌드 플러그인: dist/sw.js(서비스 워커)를 만듭니다. 본문은 src/pwa/serviceWorker.ts.
 * seoPlugin 다음에 두어 페이지별 index.html까지 미리 받아 둘 목록에 넣습니다.
 * 버전 = 미리 받아 둘 파일 이름 목록의 해시 → 빌드 결과가 바뀌면 sw.js도 바뀌어 새 버전이 설치됩니다.
 */
function pwaPlugin(): Plugin {
  return {
    name: 'realtax-pwa',
    enforce: 'post',
    generateBundle(_, bundle) {
      const urls = [...Object.keys(bundle).map(precacheUrl).filter((u): u is string => u !== null), ...PUBLIC_PRECACHE];
      const html = Object.values(bundle)
        .filter((f) => f.type === 'asset' && f.fileName.endsWith('.html'))
        .map((f) => (f.type === 'asset' ? String(f.source) : ''))
        .join('');
      const key = [...urls].sort().join('|') + html;
      let h = 0;
      for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0;
      const version = (h >>> 0).toString(36);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: renderServiceWorker(version, urls) });
    },
  };
}

export default defineConfig({
  plugins: [react(), seoPlugin(), pwaPlugin()],
  server: {
    port: 5173,
    // 목업 모드가 아닐 때 /api 요청을 FastAPI로 넘깁니다 (guide.md §3).
    proxy: { '/api': 'http://localhost:8000' },
    // WSL에서 /mnt/c(윈도우 드라이브·OneDrive) 아래 파일은 변경 알림(inotify)이 오지 않아 폴링으로 감시합니다.
    watch: process.cwd().startsWith('/mnt/') ? { usePolling: true, interval: 300 } : undefined,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
