/// <reference types="vitest" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// @types/node 없이 process.cwd()만 쓰기 위한 최소 선언
declare const process: { cwd(): string };

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 목업 모드가 아닐 때 /api 요청을 FastAPI로 넘깁니다 (guide.md §3).
    proxy: { '/api': 'http://localhost:8000' },
    // WSL에서 /mnt/c(윈도우 드라이브·OneDrive) 아래 파일은 변경 알림(inotify)이 오지 않아 폴링으로 감시합니다.
    watch: process.cwd().startsWith('/mnt/') ? { usePolling: true, interval: 300 } : undefined,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
