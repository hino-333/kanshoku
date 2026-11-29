/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { serviceWorker } from './pwa/plugin.mjs';

export default defineConfig({
  // serviceWorker：ホーム画面に置いたとき 電波がなくても遊べるようにする（pwa/ を見る）
  plugins: [react(), serviceWorker()],
  base: './',
  // public/assets（イラスト）と混ざらないよう、ビルドしたJS・CSSは別フォルダへ
  build: { assetsDir: '_app' },
  server: { host: true, port: 5173 },
  test: { environment: 'jsdom', include: ['src/test/**/*.test.ts'] },
});
