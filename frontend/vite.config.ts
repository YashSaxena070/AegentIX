import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), {
    name: 'release-revision',
    generateBundle() {
      const sha = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? '';
      this.emitFile({ type: 'asset', fileName: 'revision.json', source: JSON.stringify({
        revision: /^[0-9a-f]{40}$/.test(sha) ? sha : null,
      }) });
    },
  }],
  server: {
    port: 5173,
    // In development, /api requests go to the backend.
    proxy: { '/api': { target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000', changeOrigin: true } },
  },
});
