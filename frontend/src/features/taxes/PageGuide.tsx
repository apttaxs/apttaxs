import { guideHtml } from '../../seo/guide';

/** 계산기 아래 예시 표·자주 묻는 질문. 글은 src/seo/guide.ts에서 고칩니다(고정 문구라 HTML로 넣어도 안전). */
export function PageGuide({ path }: { path: string }) {
  const html = guideHtml(path);
  if (!html) return null;
  return <section className="no-print mt-10" dangerouslySetInnerHTML={{ __html: html }} />;
}
