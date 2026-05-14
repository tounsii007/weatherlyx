// ESLint flat config — extends the shared preset from @weatherlyx/config.
// We deliberately avoid `parserOptions.project` here so files that live in
// `src/` but aren't part of `tsconfig.json`'s include (e.g. import-geonames.ts
// which `migrate.ts` invokes) don't trip a parsing error. Type-aware rules
// are valuable but not load-bearing for this codebase yet.
import base from '@weatherlyx/config/eslint';

export default [
  ...base,
  {
    rules: {
      // NestJS-specific noise — these idioms are first-class in Nest:
      //   - DTO classes are meant to be just decorator-annotated property bags
      //     (no methods) so class-validator can wire schemas at runtime.
      //   - Non-null assertions on SQL row lookups are reasonable: the
      //     surrounding `if (!row)` has already narrowed the value.
      //   - consistent-type-imports would rewrite Nest service imports to
      //     `import type` which strips the runtime class reference Nest's DI
      //     container needs at construction time. Disable for backend.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-extraneous-class': 'off',
      '@typescript-eslint/consistent-type-imports': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  { ignores: ['dist/**', 'test/**', '*.config.js'] },
];
