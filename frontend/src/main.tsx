import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import { App } from './App';
import { setTransport, USE_MOCK } from './api/client';
import { mockTransport } from './api/mock/server';
import { ToastProvider } from './components/Toast';
import { CalculationProvider } from './features/result/CalculationContext';
import { registerServiceWorker } from './pwa/register';
import './index.css';

// 백엔드 API가 완성되기 전에는 브라우저 안의 목업 API로 동작합니다(.env.development의 VITE_API_MOCK).
if (USE_MOCK) setTransport(mockTransport);

// 홈 화면에 설치·오프라인 사용(PWA). 운영 빌드에서만 동작합니다.
registerServiceWorker();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <CalculationProvider>
            <App />
          </CalculationProvider>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
