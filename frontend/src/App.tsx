import { Route, Routes } from 'react-router-dom';

import { Layout } from './components/Layout';
import { HistoryDetailPage } from './features/history/HistoryDetailPage';
import { HistoryPage } from './features/history/HistoryPage';
import { NotFoundPage } from './features/NotFoundPage';
import { ResultPage } from './features/result/ResultPage';
import { RulesPage } from './features/rules/RulesPage';
import { TaxHubPage } from './features/taxes/TaxHubPage';
import { STAGES } from './features/taxes/types';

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
        <Route path="result" element={<ResultPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="history/:id" element={<HistoryDetailPage />} />
        <Route path="rules" element={<RulesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
