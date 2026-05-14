import preset from '@weatherlyx/config/tailwind';
import type { Config } from 'tailwindcss';

// The `presets` field accepts `Config[]` but the shared preset is loose-typed
// (`packages/config/tailwind/index.js` has no .d.ts), so cast through unknown.
const config: Config = {
  presets: [preset as unknown as Config],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
};
export default config;
