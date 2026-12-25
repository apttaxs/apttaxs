import { guideHtml, renderBody } from './guide';
import { metaFor, PUBLIC_PAGES } from './pages';

it('빌드용 본문: 모든 공개 페이지에 큰 제목 하나와 다른 페이지 링크', () => {
  for (const p of PUBLIC_PAGES) {
    const html = renderBody(p);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(`>${p.heading}</h1>`);
    expect(html.match(/<a href/g)).toHaveLength(PUBLIC_PAGES.length - 1);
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
  expect(guideHtml('/acquisition')).toBe('');
});
