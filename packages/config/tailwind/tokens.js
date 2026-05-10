/**
 * Design tokens. Colors are HSL so we can theme via CSS custom properties.
 * Glass + gradient layers are defined here so web and any future RN bridge agree.
 */
export const tokens = {
  colors: {
    bg: 'hsl(var(--bg))',
    fg: 'hsl(var(--fg))',
    muted: 'hsl(var(--muted))',
    'muted-fg': 'hsl(var(--muted-fg))',
    card: 'hsl(var(--card) / <alpha-value>)',
    'card-fg': 'hsl(var(--card-fg))',
    border: 'hsl(var(--border) / <alpha-value>)',
    primary: 'hsl(var(--primary))',
    'primary-fg': 'hsl(var(--primary-fg))',
    accent: 'hsl(var(--accent))',
    danger: 'hsl(var(--danger))',
    warning: 'hsl(var(--warning))',
    success: 'hsl(var(--success))',
  },
  radii: { sm: '0.5rem', md: '0.875rem', lg: '1.25rem', xl: '1.75rem', pill: '9999px' },
  blur: { glass: '24px' },
  shadow: {
    glass: '0 24px 60px -24px hsl(var(--fg) / 0.25), inset 0 1px 0 0 hsl(0 0% 100% / 0.08)',
  },
};
