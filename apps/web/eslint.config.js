// ESLint flat config — extends the shared preset, plus React-hooks support.
// `next lint` is being deprecated in favor of ESLint directly; our `pnpm lint`
// script (`next lint`) reads this config automatically.
import base from '@weatherlyx/config/eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  ...base,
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
