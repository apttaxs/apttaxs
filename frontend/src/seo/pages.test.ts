import { canonicalUrl, metaFor, NOT_FOUND, PUBLIC_PAGES, renderHead, renderSitemap } from './pages';

it('페이지별 메타: 공개 페이지는 index, 없앤 화면·없는 주소는 noindex', () => {
  expect(metaFor('/transfer').title).toMatch(/^양도세 계산기/);
  expect(metaFor('/transfer/').path).toBe('/transfer');
  expect(metaFor('/holding').keywords).toEqual(expect.arrayContaining(['세제개편안', '보유세', '부동산세금계산']));
  expect(metaFor('/history').index).toBe(false);
  expect(metaFor('/result').index).toBe(false);
  expect(metaFor('/nope').index).toBe(false);
  expect(canonicalUrl(metaFor('/'))).toBe('https://apttaxs.com/');
  expect(canonicalUrl(metaFor('/rules'))).toBe('https://apttaxs.com/rules/');
});

it('빌드용 <head>: 제목·설명·canonical·JSON-LD', () => {
  const h = renderHead(metaFor('/transfer'));
  expect(h).toContain('<link rel="canonical" href="https://apttaxs.com/transfer/" />');
  expect(h).toContain('<meta name="robots" content="index, follow, max-image-preview:large" />');
  expect(h).toContain('"@type":"WebApplication"');
});

it('애드센스 코드는 공개 페이지에만, 없는 주소는 noindex에 광고 없음', () => {
  for (const p of PUBLIC_PAGES) expect(renderHead(p)).toContain('ca-pub-4399619998697703');
  const h = renderHead(NOT_FOUND);
  expect(h).toContain('content="noindex, nofollow"');
  expect(h).not.toContain('adsbygoogle');
  expect(h).not.toContain('canonical');
});

it('sitemap.xml: 공개 페이지만, 우선순위·빈도 포함', () => {
  const xml = renderSitemap('2026-12-16');
  expect(xml.match(/<url>/g)).toHaveLength(PUBLIC_PAGES.length);
  expect(xml).toContain('<loc>https://apttaxs.com/transfer/</loc>');
  expect(xml).toContain('<priority>1.0</priority>');
  expect(xml).not.toContain('/history');
  expect(xml).not.toContain('/result');
});

it('제목 40자·설명 80자 이내(네이버 서치어드바이저 권고)', () => {
  for (const p of PUBLIC_PAGES) expect([...p.title].length, p.title).toBeLessThanOrEqual(40);
  for (const p of PUBLIC_PAGES) expect([...p.description].length, p.description).toBeLessThanOrEqual(80);
});
