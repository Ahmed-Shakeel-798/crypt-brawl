import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// In development the web app proxies Socket.IO to the game server, so the browser
// only ever talks to one origin. Override the target with SERVER_URL (e.g. in Docker).
const serverUrl = process.env['SERVER_URL'] ?? 'http://localhost:3001';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // DEV_HOST=0.0.0.0 exposes the dev server outside a container (see docker-compose.yml).
    host: process.env['DEV_HOST'] ?? 'localhost',
    proxy: {
      '/socket.io': { target: serverUrl, ws: true },
      '/health': { target: serverUrl },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
