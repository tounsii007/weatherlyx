// ESLint flat config — extends the shared preset plus the Next.js
// core-web-vitals preset.
//
// eslint-config-next@16 ships a *native flat config* (an array of flat config
// objects). It must be imported and spread directly. The previous version
// wrapped it in `FlatCompat.extends('next/core-web-vitals')`; FlatCompat is a
// translation shim for *legacy eslintrc* configs and feeds whatever it loads
// through @eslint/eslintrc's schema validator. A flat config fails that legacy
// schema, and when the validator tries to JSON.stringify the offending value
// to format the error it walks into eslint-plugin-react's self-referential
// `configs.flat.plugins.react`, throwing
// "Converting circular structure to JSON". Importing the flat config directly
// sidesteps the shim entirely.
//
// We invoke `eslint .` directly (see package.json's `lint` script). The old
// `next lint` wrapper is deprecated upstream — Next 16 removes it.
import { baseNoImport } from '@weatherlyx/config/eslint';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

// `baseNoImport` (via typescript-eslint's `configs.strict`) already registers
// the `@typescript-eslint` plugin. The Next flat config bundles its *own* copy
// of typescript-eslint and re-registers `@typescript-eslint` under the same
// key — ESLint 9 rejects redefining a plugin with a different instance
// ("Cannot redefine plugin @typescript-eslint"). Strip the duplicate
// registration from the Next array so our single instance wins; Next's parser
// and rules in that block are preserved.
const nextConfig = nextCoreWebVitals.map((entry) => {
  if (!entry.plugins || !('@typescript-eslint' in entry.plugins)) return entry;
  const { '@typescript-eslint': _dropped, ...plugins } = entry.plugins;
  return { ...entry, plugins };
});

export default [
  // baseNoImport omits the `plugins: { import }` declaration — the Next config
  // (below) registers eslint-plugin-import itself, and ESLint 9 errors on
  // duplicate plugin instances under the same key in flat config.
  // See packages/config/eslint/index.js.
  ...baseNoImport,

  // Native flat config array: registers react / react-hooks / import /
  // jsx-a11y / @next/next and enables next/core-web-vitals + react-hooks rules.
  ...nextConfig,

  {
    rules: {
      // Next.js + React 19 idioms — relax base rules that conflict with framework.
      'react/no-unescaped-entities': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      // Disabled to match the backend preset (same rationale). With
      // `noUncheckedIndexedAccess` on, the guarded-index idiom
      // `pts[length - 1]!` and narrowing-through-a-boolean
      // `gusty ? fmtWind(current.windGust!) : …` (where `gusty` already proves
      // `windGust != null`) both require a non-null assertion the compiler's
      // control-flow analysis can't otherwise carry. Rewriting every site with
      // intermediate bindings is churn that adds no safety.
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // react-hooks@7 ships a much broader recommended set than v4/v5. The
      // load-bearing rules stay strict: `rules-of-hooks` (error) and
      // `exhaustive-deps` (warn, so existing eslint-disable comments remain
      // valid escape hatches). The remaining v7 rules are still experimental
      // (React Compiler-driven heuristics: immutability, purity, manual-memo,
      // static-components, …) and produce noisy false positives on idiomatic
      // code, so we down-rank them to warnings rather than mask them — they
      // still surface in output without failing the gate.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/use-memo': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/set-state-in-render': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/globals': 'warn',
      'react-hooks/error-boundaries': 'warn',
      'react-hooks/config': 'warn',
      'react-hooks/gating': 'warn',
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
