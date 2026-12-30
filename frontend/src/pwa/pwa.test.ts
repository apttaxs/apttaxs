import manifest from '../../public/site.webmanifest?raw';
import { precacheUrl, PUBLIC_PRECACHE, renderServiceWorker } from './serviceWorker';

describe('PWA', () => {
  it('빌드 파일 이름을 미리 받아 둘 주소로 바꾼다', () => {
    expect(precacheUrl('index.html')).toBe('/');
    expect(precacheUrl('transfer/index.html')).toBe('/transfer/');
    expect(precacheUrl('assets/index-abc.js')).toBe('/assets/index-abc.js');
    expect(precacheUrl('sw.js')).toBeNull();
    expect(precacheUrl('sitemap.xml')).toBeNull();
    expect(precacheUrl('404.html')).toBeNull();
    expect(precacheUrl('assets/index-abc.js.map')).toBeNull();
  });

  it('서비스 워커 본문은 올바른 JS이고 버전·목록을 담는다', () => {
    const src = renderServiceWorker('v1', ['/', '/assets/a.js', '/']);
    expect(() => new Function(src)).not.toThrow();
    expect(src).toContain('"v1"');
    expect(src.match(/"\/assets\/a\.js"/g)).toHaveLength(1);
    expect(src).toContain("startsWith('/api/')");
  });

  it('매니페스트: 설치에 필요한 항목과 바로가기', () => {
    const m = JSON.parse(manifest);
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/');
    expect(m.icons.some((i: { sizes: string }) => i.sizes === '192x192')).toBe(true);
    expect(m.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
    expect(m.shortcuts.map((s: { url: string }) => s.url)).toEqual(['/transfer/', '/holding/', '/acquisition/']);
    for (const i of m.icons) expect(PUBLIC_PRECACHE).toContain(i.src);
  });
});
