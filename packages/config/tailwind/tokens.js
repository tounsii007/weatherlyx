/**
 * Design tokens for WeatherlyX.
 *
 * Architecture
 * ------------
 *   - Colors are HSL so we can theme via CSS custom properties (`hsl(var(--bg))`).
 *   - Weather-adaptive accent palettes live in `--weather-*` vars that JS sets at
 *     runtime based on current conditions, so cards/buttons tint dynamically.
 *   - Elevation is a 4-tier surface scale (surface-1 = body, surface-4 = popovers)
 *     plus a glass tier used by floating cards.
 *   - Motion timings live alongside colors so the same names are reused in CSS
 *     animations, Framer Motion presets, and `transition-*` Tailwind utilities.
 */
export const tokens = {
  colors: {
    // ---- Base surfaces ----
    bg: 'hsl(var(--bg))',
    fg: 'hsl(var(--fg))',
    muted: 'hsl(var(--muted))',
    'muted-fg': 'hsl(var(--muted-fg))',
    card: 'hsl(var(--card) / <alpha-value>)',
    'card-fg': 'hsl(var(--card-fg))',
    border: 'hsl(var(--border) / <alpha-value>)',

    // ---- Elevation tiers (translucent over bg) ----
    'surface-1': 'hsl(var(--surface-1) / <alpha-value>)',
    'surface-2': 'hsl(var(--surface-2) / <alpha-value>)',
    'surface-3': 'hsl(var(--surface-3) / <alpha-value>)',
    'surface-4': 'hsl(var(--surface-4) / <alpha-value>)',

    // ---- Brand + semantic ----
    primary: 'hsl(var(--primary))',
    'primary-fg': 'hsl(var(--primary-fg))',
    accent: 'hsl(var(--accent))',
    info: 'hsl(var(--info))',
    danger: 'hsl(var(--danger))',
    warning: 'hsl(var(--warning))',
    success: 'hsl(var(--success))',

    // ---- Weather-adaptive accent (set by useWeatherTheme()) ----
    weather: 'hsl(var(--weather-accent))',
    'weather-soft': 'hsl(var(--weather-accent) / 0.15)',
    'weather-glow': 'hsl(var(--weather-glow))',

    // ---- Focus ring ----
    ring: 'hsl(var(--ring))',
  },

  radii: {
    xs: '0.375rem',
    sm: '0.5rem',
    md: '0.875rem',
    lg: '1.25rem',
    xl: '1.75rem',
    '2xl': '2.25rem',
    '3xl': '3rem',
    pill: '9999px',
  },

  blur: {
    glass: '24px',
    'glass-heavy': '40px',
    'glass-subtle': '12px',
  },

  shadow: {
    glass:
      '0 1px 1px 0 hsl(var(--bg) / 0.55), 0 8px 24px -12px hsl(var(--bg) / 0.7), 0 28px 56px -26px hsl(0 0% 0% / 0.5), inset 0 1px 0 0 hsl(0 0% 100% / 0.1)',
    'glass-lg':
      '0 2px 2px 0 hsl(var(--bg) / 0.6), 0 12px 32px -14px hsl(var(--bg) / 0.75), 0 40px 80px -32px hsl(0 0% 0% / 0.6), inset 0 1px 0 0 hsl(0 0% 100% / 0.14)',
    glow:
      '0 0 32px -4px hsl(var(--weather-glow) / 0.55), 0 0 8px -2px hsl(var(--weather-glow) / 0.4)',
    'glow-sm':
      '0 0 16px -4px hsl(var(--weather-glow) / 0.45)',
    'inner-glow':
      'inset 0 1px 0 0 hsl(0 0% 100% / 0.1), inset 0 -1px 0 0 hsl(0 0% 0% / 0.15)',
  },

  /**
   * Motion durations + easings shared with Framer Motion presets.
   * `swift` = small UI feedback (button press, icon morph).
   * `flow`  = medium transitions (page enter, sheet slide).
   * `lush`  = large hero animations (weather background, temperature reveal).
   */
  motion: {
    duration: {
      swift: '160ms',
      flow: '320ms',
      lush: '620ms',
    },
    easing: {
      // Standard material-style easing
      standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
      // Decelerate (enter)
      decelerate: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
      // Accelerate (exit)
      accelerate: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
      // Bounce — used for icons + emoji reactions
      spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    },
  },
};
