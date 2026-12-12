import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run dev` serves the UI on :5173 and proxies the API + dashboard
// websocket to a Tunnelite server you run separately (`node server.js`).
const BACKEND = process.env.TUNNELITE_BACKEND || 'http://localhost:4100';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/__api': { target: BACKEND, changeOrigin: true },
      '/__auth': { target: BACKEND, changeOrigin: true },
      '/__dashboard': { target: BACKEND, changeOrigin: true, ws: true },
    },
  },
});
