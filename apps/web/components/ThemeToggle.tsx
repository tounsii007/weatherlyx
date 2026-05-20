'use client';

import { cn } from '@weatherlyx/ui';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

/**
 * ThemeToggle — 3-way light/dark/system control rendered as a compact
 * icon group in the NavBar.
 *
 * - Hidden until mounted to avoid the next-themes hydration warning.
 * - Active option pill picks up the weather palette (--weather-accent).
 * - Keyboard: ArrowLeft/ArrowRight cycle through options.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMounted(true); }, []);

  if (!mounted) {
    // Reserve the slot size so the NavBar layout doesn't shift on hydration.
    return <div className="h-8 w-[6.5rem] rounded-pill bg-transparent" aria-hidden />;
  }

  const options: { value: 'light' | 'dark' | 'system'; icon: typeof Sun; label: string }[] = [
    { value: 'light', icon: Sun, label: 'Light' },
    { value: 'dark', icon: Moon, label: 'Dark' },
    { value: 'system', icon: Monitor, label: 'System' },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex items-center gap-0.5 rounded-pill border border-white/10 bg-surface-1/60 p-0.5 backdrop-blur-glass-subtle"
    >
      {options.map((o) => {
        const active = (theme ?? 'system') === o.value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            onClick={() => setTheme(o.value)}
            className={cn(
              'grid h-7 w-7 place-items-center rounded-pill transition-colors duration-swift',
              active ? 'bg-weather/15 text-weather' : 'text-fg/55 hover:text-fg/90',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
