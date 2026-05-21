// Flat-config ESLint preset shared across all TS packages.
// Reuse via: import config from '@weatherlyx/config/eslint'; export default config;
//
// We expose two variants:
//   - default     : full preset (TS strict + import plugin + rules).
//                   Used by backend, packages/api, packages/ui, packages/shared.
//   - baseNoImport: same minus the `plugins: { import }` declaration, used by
//                   apps/web because eslint-config-next 15.5+ ships its own
//                   `eslint-plugin-import` registration and ESLint 9 rejects
//                   duplicate plugin keys in flat config.
import js from '@eslint/js';
import ts from 'typescript-eslint';
import importPlugin from 'eslint-plugin-import';

const sharedRules = {
  'no-console': ['warn', { allow: ['warn', 'error'] }],
  '@typescript-eslint/consistent-type-imports': 'error',
  '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  'import/order': [
    'error',
    {
      groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
      'newlines-between': 'always',
      alphabetize: { order: 'asc' },
    },
  ],
};

/** Full preset — declares the `import` plugin, suitable for non-Next consumers. */
const base = [
  js.configs.recommended,
  ...ts.configs.strict,
  {
    plugins: { import: importPlugin },
    rules: sharedRules,
  },
  { ignores: ['dist/**', '.next/**', '.turbo/**', 'node_modules/**'] },
];

/** Rules-only variant — the consumer must register `eslint-plugin-import`
 *  themselves (or rely on a downstream preset like next/core-web-vitals
 *  doing so). Avoids the "Cannot redefine plugin 'import'" error in apps/web. */
export const baseNoImport = [
  js.configs.recommended,
  ...ts.configs.strict,
  { rules: sharedRules },
  { ignores: ['dist/**', '.next/**', '.turbo/**', 'node_modules/**'] },
];

export default base;
