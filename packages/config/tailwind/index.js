import { tokens } from './tokens.js';

/** Shared Tailwind preset. Apps extend it with their own `content` paths. */
export default {
  darkMode: ['class'],
  theme: {
    extend: {
      colors: tokens.colors,
      borderRadius: tokens.radii,
      backdropBlur: { glass: tokens.blur.glass },
      boxShadow: { glass: tokens.shadow.glass },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-up': 'fadeUp 380ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'shimmer': 'shimmer 2s linear infinite',
        'rain-fall': 'rainFall 1.2s linear infinite',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translate3d(0, 12px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        rainFall: {
          '0%': { transform: 'translate3d(0, -20%, 0)' },
          '100%': { transform: 'translate3d(0, 120%, 0)' },
        },
      },
    },
  },
  plugins: [],
};
