import { defineConfig } from 'vitest/config';

/**
 * Vitest config for the @weatherlyx/ui package.
 *
 * We use happy-dom instead of jsdom — it's about 3× faster for our use
 * case (no XHR, no canvas, no service worker), which matters because the
 * UI package's tests run on every PR.  globals=true so test files don't
 * need to import describe/expect/it explicitly.
 *
 * `esbuild.jsxImportSource: 'react'` + `jsx: 'automatic'` enables the new
 * JSX runtime so test files can use JSX without an explicit `import React
 * from 'react'` line.  Our source tsconfig uses jsx="preserve" because
 * Next.js handles the transform — vitest doesn't go through Next, so we
 * configure the transform here.
 */
export default defineConfig({
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'react',
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'test/**/*.{test,spec}.{ts,tsx}'],
    css: false,
  },
});
