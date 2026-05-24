'use client';

import { useTranslations } from 'next-intl';

import { useUi } from '@/lib/store';

/**
 * UnitsToggle — one-tap °C ↔ °F switcher.
 *
 * Lives in the nav header next to the search trigger.  Switching temperature
 * also switches wind / precip / pressure / distance to the matching metric or
 * imperial defaults so the user gets a consistent set rather than half-and-half.
 *
 * Kept intentionally tiny — the full units panel still lives in Settings for
 * users who want °C with km/h while keeping inches for precipitation.
 */
export function UnitsToggle() {
  const t = useTranslations();
  const unit = useUi((s) => s.units.temperature);
  const setUnits = useUi((s) => s.setUnits);

  function toggle() {
    if (unit === 'c') {
      setUnits({
        temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi',
      });
    } else {
      setUnits({
        temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km',
      });
    }
  }

  const label = unit === 'c' ? '°C' : '°F';
  const next  = unit === 'c' ? '°F' : '°C';
  const aria = t.has('settings.units.title')
    ? `${t('settings.units.title')}: ${label} (${t.has('common.switch') ? t('common.switch' as never) : 'switch'} ${next})`
    : `Units: ${label} (switch to ${next})`;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={aria}
      title={aria}
      className={[
        'inline-flex h-9 min-w-[3rem] items-center justify-center rounded-pill',
        'border border-white/10 bg-surface-2/60 px-3 text-fluid-xs font-semibold',
        'text-fg/80 backdrop-blur-glass',
        'transition-all duration-swift ease-standard',
        'hover:border-white/20 hover:bg-surface-3/70 hover:text-fg',
        'active:scale-[0.96]',
      ].join(' ')}
    >
      <span className="tabular-nums">{label}</span>
    </button>
  );
}
