import { Route, Routes } from 'react-router-dom';

import { Layout } from './components/Layout';
import { HistoryDetailPage } from './features/history/HistoryDetailPage';
import { HistoryPage } from './features/history/HistoryPage';
import { NotFoundPage } from './features/NotFoundPage';
import { ResultPage } from './features/result/ResultPage';
import { RulesPage } from './features/rules/RulesPage';
import { TaxHubPage } from './features/taxes/TaxHubPage';

/** 레이아웃과 라우트 (front.md §2) */
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<TaxHubPage />} />
        <Route path="result" element={<ResultPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="history/:id" element={<HistoryDetailPage />} />
        <Route path="rules" element={<RulesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
