import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * Lightweight unit-test runner for the web app's *pure logic* — number/string
 * transforms in the helper modules that need neither a DOM nor a server.
 *
 * Scope is deliberately narrow (`**\/*.test.ts`, excluding the Playwright
 * `e2e/` specs which run under `@playwright/test`). Environment is `node`: the
 * helpers only touch `Intl`, which Node provides, so we skip the cost and flake
 * of spinning up jsdom/happy-dom. Component/DOM coverage stays in Playwright.
 */
export default defineConfig({
  resolve: {
    // Mirror the `@/…` path alias from tsconfig so helper imports resolve.
    alias: {
      '@': fileURLToPath(new URL('./', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.test.ts'],
    exclude: ['e2e/**', 'node_modules/**', '.next/**'],
    globals: false,
    coverage: { reporter: ['text'] },
  },
});
