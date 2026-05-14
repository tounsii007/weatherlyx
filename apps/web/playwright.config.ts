import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E config.
 *
 * Two projects:
 *   - 'mobile-chrome' — iPhone 13 viewport, primary user agent
 *   - 'desktop-firefox' — cross-browser smoke
 *
 * `webServer` boots `next start` (production build) before the suite. CI flow
 * builds once with `pnpm build` and reuses the output here.
 */
// exactOptionalPropertyTypes: assemble optional config keys conditionally so
// TS never sees `undefined` where the type wants the key absent.
const config: Parameters<typeof defineConfig>[0] = {
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  timeout: 30_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',

  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    locale: 'en-US',
  },

  projects: [
    { name: 'mobile-chrome',   use: { ...devices['iPhone 13'] } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
  ],
};

if (process.env.CI) config.workers = 1;
if (!process.env.PLAYWRIGHT_BASE_URL) {
  config.webServer = {
    command: 'pnpm --filter @weatherlyx/web start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  };
}

export default defineConfig(config);
