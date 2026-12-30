import { Route, Routes } from 'react-router-dom';

import { Layout } from './components/Layout';
import { NotFoundPage } from './features/NotFoundPage';
import { TextPage } from './features/TextPage';
import { TaxHubPage } from './features/taxes/TaxHubPage';
import { STAGES } from './features/taxes/types';
import { PUBLIC_PAGES } from './seo/pages';

/** 레이아웃과 라우트 (front.md §2) */
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* 계산기 단계마다 주소를 따로 둡니다(검색 노출용). 같은 컴포넌트라 탭을 옮겨도 입력이 유지됩니다. */}
        <Route index element={<TaxHubPage />} />
        {STAGES.map((s) => (
          <Route key={s} path={s} element={<TaxHubPage />} />
        ))}
        <Route path="rules" element={<TextPage />} />
        {PUBLIC_PAGES.filter((p) => p.path.startsWith('/guide/')).map((p) => (
          <Route key={p.path} path={p.path.slice(1)} element={<TextPage />} />
        ))}
        <Route path="about" element={<TextPage />} />
        <Route path="privacy" element={<TextPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
