import { defineConfig, devices } from '@playwright/test';

/**
 * Runs exactly what is deployed (run `pnpm build` first): the bundled game server, which
 * also serves the built web app (WEB_DIST), as one service on one address.
 */
const PORT = 3101;
const URL = `http://localhost:${PORT}`;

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
    baseURL: URL,
    trace: 'off',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'node ../apps/server/dist/index.js',
    url: `${URL}/health`,
    reuseExistingServer: !process.env['CI'],
    env: {
      PORT: String(PORT),
      HOST: '127.0.0.1',
      WEB_DIST: '../apps/web/dist',
      LOG_LEVEL: 'warn',
      FORFEIT_TIMEOUT_MS: String(FORFEIT_TIMEOUT_MS),
      ...(process.env['DATABASE_URL'] ? { DATABASE_URL: process.env['DATABASE_URL'] } : {}),
    },
  },
});
