'use client';

import { cn, MotionSpan } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';
import { Cloud, Map, Settings, MapPinned, Star, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { ThemeToggle } from './ThemeToggle';

/** Shared springs (Aurora Deep motion language). `springSnappy` gives the
 *  active-state indicator a tight iOS "magic-ink" settle. */
const springSnappy = { type: 'spring', stiffness: 420, damping: 30 } as const;

/**
 * NavBar — primary navigation.
 *
 * Two flavours rendered side-by-side, branched only on `md:` breakpoint:
 *   • Desktop: glass top bar with a Framer Motion `layoutId` pill that
 *     slides between active links — same effect as iOS' segmented control.
 *   • Mobile: glass bottom bar with a rising weather-tinted indicator
 *     above the active icon plus subtle haptic-feeling scale on press.
 *
 * The animated indicator uses `layoutId` rather than CSS transitions so the
 * pill smoothly morphs from one item to another even when their widths
 * differ (Home is 5ch vs. Settings 8ch).
 */
const ITEMS: ReadonlyArray<{
  href: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean; strokeWidth?: number }>;
  key: string;
  fallback: string;
}> = [
  { href: '',          icon: Cloud,     key: 'nav.home',     fallback: 'Home' },
  { href: '/radar',    icon: Map,       key: 'nav.radar',    fallback: 'Radar' },
  { href: '/compare',  icon: Star,      key: 'nav.compare',  fallback: 'Compare' },
  { href: '/trip',     icon: MapPinned, key: 'nav.premium',  fallback: 'Trip' },
  { href: '/settings', icon: Settings,  key: 'nav.settings', fallback: 'Settings' },
];

export function NavBar() {
  const t = useTranslations();
  const params = useParams<{ locale: string }>();
  const path = usePathname() ?? '/';
  const locale = params?.locale ?? 'en';
  const desktopId = useId();
  const mobileId = useId();
  const reduce = useReducedMotion() ?? false;

  function label(item: (typeof ITEMS)[number]) {
    return t.has(item.key) ? t(item.key) : item.fallback;
  }
  function fullHref(item: (typeof ITEMS)[number]) {
    return `/${locale}${item.href}`;
  }
  function isActive(item: (typeof ITEMS)[number]) {
    const target = fullHref(item);
    if (target === `/${locale}`) return path === `/${locale}` || path === `/${locale}/`;
    return path.startsWith(target);
  }

  return (
    <>
      {/* Desktop: glass top bar with sliding active pill */}
      <nav
        aria-label="Primary"
        className="hidden md:flex sticky top-0 z-30 items-center gap-3 border-b border-white/8 bg-bg/65 px-4 py-2.5 backdrop-blur-glass-heavy"
      >
        <Link
          href={`/${locale}`}
          className="group flex items-center gap-2 rounded-pill px-2 py-1 font-display font-semibold text-fluid-base tracking-tight-x"
        >
          <span className="relative grid h-7 w-7 place-items-center rounded-full bg-weather/15 text-weather">
            <Sparkles aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            <span className="pointer-events-none absolute inset-0 rounded-full bg-weather/30 blur-md opacity-0 transition-opacity duration-flow group-hover:opacity-100" />
          </span>
          WeatherlyX
        </Link>

        <ul className="ml-auto flex items-center gap-0.5">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <li key={item.href || 'home'}>
                <Link
                  href={fullHref(item)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-fluid-sm transition-colors duration-swift',
                    active ? 'text-fg' : 'text-fg/55 hover:text-fg/90',
                  )}
                >
                  {active && (
                    <MotionSpan
                      layoutId={`nav-active-${desktopId}`}
                      transition={reduce ? { duration: 0 } : springSnappy}
                      className="absolute inset-0 -z-10 rounded-pill border border-white/10 bg-surface-3/85 shadow-inner-glow"
                    />
                  )}
                  <Icon
                    className={cn(
                      'h-4 w-4 transition-transform duration-swift ease-standard',
                      active && 'scale-110',
                    )}
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  {label(item)}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Theme toggle — kept slim and right-anchored so the nav stays
            balanced even on shorter window widths. */}
        <div className="ml-2">
          <ThemeToggle />
        </div>
      </nav>

      {/* Mobile: glass bottom bar with rising indicator + active scale */}
      <nav
        aria-label="Primary"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-white/8 bg-bg/85 pb-safe-bottom backdrop-blur-glass-heavy"
      >
        <ul className="grid grid-cols-5">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <li key={item.href || 'home'}>
                <Link
                  href={fullHref(item)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors duration-swift active:scale-95',
                    active ? 'text-weather' : 'text-fg/50',
                  )}
                >
                  {active && (
                    <MotionSpan
                      layoutId={`nav-bottom-${mobileId}`}
                      transition={reduce ? { duration: 0 } : springSnappy}
                      className="absolute -top-px left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-weather shadow-glow-sm"
                    />
                  )}
                  <Icon className={cn('h-5 w-5 transition-transform duration-swift', active && 'scale-110')} strokeWidth={1.75} aria-hidden />
                  {label(item)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
