import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { headTags, jsonLd, metaFor } from './pages';

function upsert(selector: string, create: () => HTMLElement): HTMLElement {
  return document.head.querySelector<HTMLElement>(selector) ?? document.head.appendChild(create());
}

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  const el = upsert(`meta[${attr}="${key}"]`, () => {
    const m = document.createElement('meta');
    m.setAttribute(attr, key);
    return m;
  });
  el.setAttribute('content', content);
}

/** 주소가 바뀔 때마다 제목·설명·canonical·robots·OG·JSON-LD를 그 페이지 값으로 바꿉니다(src/seo/pages.ts). */
export function usePageMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    const meta = metaFor(pathname);
    const t = headTags(meta);
    document.title = meta.title;
    for (const [k, v] of Object.entries(t.name)) setMeta('name', k, v);
    for (const [k, v] of Object.entries(t.property)) setMeta('property', k, v);

    const canonical = document.head.querySelector('link[rel="canonical"]');
    if (t.canonical) {
      const link =
        canonical ??
        document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical' }));
      link.setAttribute('href', t.canonical);
    } else canonical?.remove();

    const ld = jsonLd(meta);
    const script = document.getElementById('ld-json');
    if (ld) {
      const s =
        script ??
        document.head.appendChild(Object.assign(document.createElement('script'), { type: 'application/ld+json', id: 'ld-json' }));
      s.textContent = JSON.stringify(ld);
    } else script?.remove();
  }, [pathname]);
}
