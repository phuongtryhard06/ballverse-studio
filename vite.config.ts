import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'api-traversal-guard',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const rawUrl = req.url ?? '';
          if (
            rawUrl.startsWith('/api') &&
            (rawUrl.includes('..') || /%2e%2e/i.test(rawUrl) || rawUrl.includes('\\'))
          ) {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Path traversal forbidden' }));
            return;
          }
          next();
        });
      },
    },
  ],
  optimizeDeps: {
    exclude: ['@napi-rs/canvas'],
  },
  ssr: {
    external: ['@napi-rs/canvas'],
  },
  server: {
    port: Number(process.env.BALLVERSE_UI_PORT ?? process.env.VITE_PORT ?? 5173),
    strictPort: false,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET ?? process.env.BALLVERSE_API_URL ?? 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
