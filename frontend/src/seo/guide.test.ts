import { calcHoldingYear, calcJointYears } from '../features/taxes/holding/engine';
import { guideHtml, propertyTaxOver9, renderBody } from './guide';
import { metaFor, pageUrl, PUBLIC_PAGES } from './pages';

it('빌드용 본문: 모든 공개 페이지에 큰 제목 하나와 다른 페이지 링크', () => {
  for (const p of PUBLIC_PAGES) {
    const html = renderBody(p);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(`>${p.heading}</h1>`);
    expect(html.match(/<li><a href/g)).toHaveLength(PUBLIC_PAGES.length - 1);
  }
});

it('보유세·양도세 본문에 화면과 같은 설명, 연도별 예시 표가 들어감', () => {
  for (const path of ['/holding', '/transfer']) {
    const html = guideHtml(path);
    expect(renderBody(metaFor(path))).toContain(html);
    for (const y of [2026, 2027, 2028, 2029]) expect(html).toContain(`${y}년</th>`);
    expect(html).not.toMatch(/NaN|undefined/);
  }
  expect(guideHtml('/holding')).toContain('비거주 1주택 종부세');
  expect(guideHtml('/transfer')).toContain('비거주 1주택');
});

it('모든 공개 페이지에 읽을 글이 충분히 있음(애드센스: 내용이 적은 페이지 방지)', () => {
  for (const { path } of PUBLIC_PAGES) {
    const html = guideHtml(path);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(html.replace(/<[^>]+>/g, '').length, path).toBeGreaterThan(500);
  }
});

it('세율 안내의 다주택 중과·장특공제는 연도별로 계산기와 같은 값', () => {
  const text = guideHtml('/rules').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  expect(text).toContain('2주택 +5%p +5%p +10%p +20%p');
  expect(text).toContain('3주택 이상 +10%p +10%p +15%p +30%p');
  expect(text).toContain('보유 1년당 4% (최대 40%) 4% (최대 40%) 2% (최대 20%) 없음');
  expect(text).toContain('공제 한도 없음 없음 20억 원 10억 원');
});

it('15억 글의 재산세 풀이가 계산기와 같은 금액', () => {
  const r = calcHoldingYear({ houseCount: 1, totalPrice: 1_500_000_000, residing: true, residingPrice: 0, adjusted: false, age: 50, holdingYears: 0, residenceYears: 0 });
  expect(propertyTaxOver9(1_500_000_000, 0.45).total).toBeCloseTo(r.propertyTax, -1);
});

it('공동명의 종부세: 18억까지 0원, 20억 거주는 손계산과 같은 금액', () => {
  for (const residing of [true, false]) expect(calcJointYears(1_800_000_000, residing).every((r) => r.comprehensiveTax === 0)).toBe(true);
  // 2027년 한 사람: (10억 − 9억) × 70% × 0.5% = 35만, 재산세 중복분 7천만 × 45% × 0.4% = 12.6만 → 22.4만 × 1.2(농특세) × 2명
  expect(calcJointYears(2_000_000_000, true)[1].comprehensiveTax).toBeCloseTo(537_600, -2);
  expect(calcJointYears(2_000_000_000, false)[1].comprehensiveTax).toBeGreaterThan(537_600);
});

it('설명글 안의 사이트 링크는 모두 있는 페이지로 감', () => {
  const known = new Set(PUBLIC_PAGES.map((p) => pageUrl(p.path)));
  for (const { path } of PUBLIC_PAGES)
    for (const [, href] of guideHtml(path).matchAll(/href="(\/[^"]*)"/g)) expect(known.has(href), `${path} → ${href}`).toBe(true);
});
