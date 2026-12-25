import robots from '../../public/robots.txt?raw';
import { canonicalUrl, metaFor, PRIVATE_PAGES, PUBLIC_PAGES, renderHead, renderSitemap } from './pages';

it('페이지별 메타: 공개 페이지는 index, 개인 화면·없는 주소는 noindex', () => {
  expect(metaFor('/transfer').title).toMatch(/^양도세 계산기/);
  expect(metaFor('/transfer/').path).toBe('/transfer');
  expect(metaFor('/holding').keywords).toEqual(expect.arrayContaining(['세제개편안', '보유세', '부동산세금계산']));
  expect(metaFor('/history').index).toBe(false);
  expect(metaFor('/history/12').index).toBe(false);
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
  expect(renderHead(metaFor('/history'))).not.toContain('canonical');
});

it('개인 화면은 noindex이고, 검색엔진이 그 표시를 읽을 수 있게 robots.txt로 막지 않음', () => {
  for (const p of PRIVATE_PAGES) {
    expect(renderHead(p)).toContain('content="noindex, nofollow"');
    expect(robots).not.toContain(`Disallow: ${p.path}`);
  }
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
