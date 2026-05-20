import { tokens } from './tokens.js';

/** Shared Tailwind preset. Apps extend it with their own `content` paths. */
export default {
  darkMode: ['class'],
  theme: {
    extend: {
      colors: tokens.colors,
      borderRadius: tokens.radii,
      backdropBlur: tokens.blur,
      boxShadow: tokens.shadow,
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      // Fluid type scale — `clamp(min, preferred, max)` so cards/headings scale
      // smoothly from phone to desktop without breakpoint thrash.
      fontSize: {
        'fluid-xs': 'clamp(0.75rem, 0.7rem + 0.2vw, 0.825rem)',
        'fluid-sm': 'clamp(0.875rem, 0.8rem + 0.3vw, 0.95rem)',
        'fluid-base': 'clamp(1rem, 0.9rem + 0.4vw, 1.125rem)',
        'fluid-lg': 'clamp(1.125rem, 1rem + 0.5vw, 1.35rem)',
        'fluid-xl': 'clamp(1.375rem, 1.2rem + 0.7vw, 1.75rem)',
        'fluid-2xl': 'clamp(1.75rem, 1.4rem + 1.4vw, 2.5rem)',
        'fluid-3xl': 'clamp(2.25rem, 1.6rem + 2.6vw, 3.75rem)',
        'fluid-hero': 'clamp(3.5rem, 2rem + 6.5vw, 6.5rem)',
      },
      letterSpacing: {
        'tight-x': '-0.045em',
        'tight-xx': '-0.06em',
      },
      // Standard rhythm extensions for hero layouts
      spacing: {
        'safe-top': 'env(safe-area-inset-top)',
        'safe-bottom': 'env(safe-area-inset-bottom)',
      },
      transitionTimingFunction: {
        standard: tokens.motion.easing.standard,
        decelerate: tokens.motion.easing.decelerate,
        accelerate: tokens.motion.easing.accelerate,
        spring: tokens.motion.easing.spring,
      },
      transitionDuration: {
        swift: '160ms',
        flow: '320ms',
        lush: '620ms',
      },
      animation: {
        'fade-up': 'fadeUp 380ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fadeIn 220ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'scale-in': 'scaleIn 280ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
        'slide-up': 'slideUp 380ms cubic-bezier(0.05, 0.7, 0.1, 1) both',
        'blur-in': 'blurIn 520ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'shimmer': 'shimmer 2s linear infinite',
        'pulse-glow': 'pulseGlow 2.4s ease-in-out infinite',
        'pulse-ring': 'pulseRing 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'rain-fall': 'rainFall 1.2s linear infinite',
        'spin-slow': 'spin 8s linear infinite',
        'float': 'float 6s ease-in-out infinite',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translate3d(0, 12px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.94)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translate3d(0, 24px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        blurIn: {
          '0%': { opacity: '0', filter: 'blur(12px)', transform: 'scale(1.02)' },
          '100%': { opacity: '1', filter: 'blur(0)', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.6', filter: 'blur(20px)' },
          '50%': { opacity: '1', filter: 'blur(28px)' },
        },
        pulseRing: {
          '0%': { transform: 'scale(0.85)', opacity: '0.7' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
        rainFall: {
          '0%': { transform: 'translate3d(0, -20%, 0)' },
          '100%': { transform: 'translate3d(0, 120%, 0)' },
        },
        float: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
          '50%': { transform: 'translate3d(0, -8px, 0)' },
        },
      },
      // Bento layouts — used by HomeDashboard's adaptive grid.
      gridTemplateColumns: {
        bento: 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))',
        'bento-lg': 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))',
      },
    },
  },
  plugins: [],
};
