import { defineConfig, devices } from '@playwright/test';

/**
 * Runs the production builds (run `pnpm build` first): the bundled game server and
 * `vite preview` of the built web app, which proxies /socket.io to the server.
 */
const SERVER_PORT = 3101;
const WEB_PORT = 4173;
const WEB_URL = `http://localhost:${WEB_PORT}`;

export const FORFEIT_TIMEOUT_MS = 4_000;

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env['CI'] ? 2 : 3,
  retries: 0,
  reporter: process.env['CI'] ? [['list'], ['github']] : 'list',
  use: {
    baseURL: WEB_URL,
    trace: 'off',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'node ../apps/server/dist/index.js',
      url: `http://localhost:${SERVER_PORT}/health`,
      reuseExistingServer: !process.env['CI'],
      env: {
        PORT: String(SERVER_PORT),
        HOST: '127.0.0.1',
        CORS_ORIGINS: WEB_URL,
        LOG_LEVEL: 'warn',
        FORFEIT_TIMEOUT_MS: String(FORFEIT_TIMEOUT_MS),
        ...(process.env['DATABASE_URL'] ? { DATABASE_URL: process.env['DATABASE_URL'] } : {}),
      },
    },
    {
      command: `pnpm --filter @crypt-brawl/web exec vite preview --port ${WEB_PORT} --strictPort --logLevel silent`,
      url: WEB_URL,
      reuseExistingServer: !process.env['CI'],
      env: { SERVER_URL: `http://127.0.0.1:${SERVER_PORT}` },
    },
  ],
});
