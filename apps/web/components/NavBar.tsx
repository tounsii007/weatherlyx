'use client';

import { Cloud, Map, Settings, MapPinned, Star, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

/**
 * Sticky top navigation. Five entries deep — anything more makes the
 * bottom-tabs on mobile feel cramped, anything less and the trip planner
 * lives one click too deep.
 *
 * Renders as a desktop horizontal bar OR a bottom-fixed mobile bar
 * depending on viewport; both branches share the same Link list.
 */
const ITEMS: ReadonlyArray<{ href: string; icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; key: string; fallback: string }> = [
  { href: '',          icon: Cloud,     key: 'nav.home',       fallback: 'Home' },
  { href: '/radar',    icon: Map,       key: 'nav.radar',      fallback: 'Radar' },
  { href: '/compare',  icon: Star,      key: 'nav.compare',    fallback: 'Compare' },
  { href: '/trip',     icon: MapPinned, key: 'nav.premium',    fallback: 'Trip' },
  { href: '/settings', icon: Settings,  key: 'nav.settings',   fallback: 'Settings' },
];

export function NavBar() {
  const t = useTranslations();
  const params = useParams<{ locale: string }>();
  const path = usePathname() ?? '/';
  const locale = params?.locale ?? 'en';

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
      {/* Desktop: top bar */}
      <nav
        aria-label="Primary"
        className="hidden md:flex sticky top-0 z-30 items-center gap-2 border-b border-white/10 bg-bg/80 backdrop-blur px-4 py-2"
      >
        <Link href={`/${locale}`} className="flex items-center gap-2 px-2 font-semibold">
          <Sparkles aria-hidden className="h-4 w-4 text-primary" /> WeatherlyX
        </Link>
        <ul className="ml-auto flex items-center gap-1">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <li key={item.href || 'home'}>
                <Link
                  href={fullHref(item)}
                  aria-current={active ? 'page' : undefined}
                  className={
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ' +
                    (active ? 'bg-white/10 text-card-fg' : 'opacity-70 hover:opacity-100')
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {label(item)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Mobile: bottom bar */}
      <nav
        aria-label="Primary"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-bg/95 backdrop-blur"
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
                  className={
                    'flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ' +
                    (active ? 'text-primary' : 'opacity-60')
                  }
                >
                  <Icon className="h-5 w-5" aria-hidden />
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
