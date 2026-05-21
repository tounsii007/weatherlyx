// ESLint flat config — extends the shared preset, the Next.js core-web-vitals
// preset (via FlatCompat because eslint-config-next@15 still ships .eslintrc-
// style configs), plus React-hooks support.
//
// We invoke `eslint .` directly (see package.json's `lint` script). The old
// `next lint` wrapper is deprecated upstream — Next 16 removes it — and it
// also prints a noisy "The Next.js plugin was not detected" warning when the
// project uses flat config, because the legacy probe doesn't traverse
// FlatCompat-wrapped configs.
import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { baseNoImport } from '@weatherlyx/config/eslint';
import reactHooks from 'eslint-plugin-react-hooks';

const __dirname = dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({ baseDirectory: __dirname });

export default [
  // baseNoImport omits the `plugins: { import }` declaration — next/core-web-vitals
  // registers eslint-plugin-import itself (since 15.5+), and ESLint 9 errors on
  // duplicate plugin keys in flat config.  See packages/config/eslint/index.js.
  ...baseNoImport,
  ...compat.extends('next/core-web-vitals'),
  {
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // Next.js + React 19 idioms — relax base rules that conflict with framework.
      'react/no-unescaped-entities': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // Enable hooks rules so existing `eslint-disable-next-line
      // react-hooks/exhaustive-deps` comments are valid escape hatches and the
      // rule itself runs in CI.
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    ignores: [
      '.next/**',
      'next-env.d.ts',
      'public/**',
      'e2e/**',
      'playwright-report/**',
      'tools/**',
      '*.config.{js,mjs,ts}',
    ],
  },
];
