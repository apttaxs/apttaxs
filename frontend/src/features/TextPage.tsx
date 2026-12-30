import { useLocation } from 'react-router-dom';

import { metaFor } from '../seo/pages';
import { PageGuide } from './taxes/PageGuide';

/** 글만 있는 페이지(세율 안내·사이트 소개·개인정보처리방침). 글은 src/seo/guide.ts에서 고칩니다. */
export function TextPage() {
  const meta = metaFor(useLocation().pathname);
  return (
    <div className="mx-auto max-w-page">
      <h1 className="text-2xl font-bold sm:text-3xl">{meta.heading}</h1>
      <p className="mt-1 text-sm text-subtle">{meta.description}</p>
      <PageGuide path={meta.path} />
    </div>
  );
}
