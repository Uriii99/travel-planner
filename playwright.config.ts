import { defineConfig, devices } from '@playwright/test';
import { AUTH_FILE } from './e2e/support';
import { DEV_PORT } from './vite.config';

/**
 * End-to-end tests against the real dev stack (Vite + the Worker + local D1), see e2e/.
 * The port comes from vite.config.ts, so the two never disagree.
 *
 * Projects: `setup` registers one E2E user through the UI and saves its signed-in state
 * (cookie + the account pin in localStorage) → every spec reuses it, no repeated logins;
 * `cleanup` deletes that user from the local D1 afterwards.
 * Vitest never runs these: vitest.config.ts only includes src/ and worker/.
 */
const baseURL = `http://localhost:${DEV_PORT}`;

export default defineConfig({
  testDir: './e2e',
  // One dev server and one local database: run serially, no cross-spec interference.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    // A trace records every typed value — the invite code from .dev.vars included. In CI
    // that code is random per run (harmless); locally it is the developer's own, so no
    // trace by default there (turn on with `npx playwright test --trace on` when needed;
    // test-results/ is gitignored — never share it).
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/, teardown: 'cleanup' },
    { name: 'cleanup', testMatch: /cleanup\.teardown\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: AUTH_FILE },
      dependencies: ['setup'],
      testMatch: /\.spec\.ts$/,
    },
  ],
  webServer: {
    // Locally: secrets if missing (never printed) + migrations, then the dev server. CI does
    // those two in their own steps (ci.yml) — not twice.
    command: process.env.CI
      ? `npm run dev -- --port ${DEV_PORT} --strictPort`
      : `node scripts/gen-dev-vars.mjs && npm run db:migrate:local && npm run dev -- --port ${DEV_PORT} --strictPort`,
    url: baseURL,
    // Locally an already running `npm run dev` is reused; CI always starts its own.
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
