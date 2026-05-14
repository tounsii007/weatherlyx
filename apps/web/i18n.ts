import { messages, negotiateLocale, type SupportedLocale } from '@weatherlyx/i18n';
import { headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

export const locales: SupportedLocale[] = ['en','de','fr','ar','es','it','tr','hi','zh','pt'];
export const defaultLocale: SupportedLocale = 'en';

/**
 * Per-request next-intl config.
 *
 * Timezone resolution priority:
 *   1. `x-weatherlyx-tz` header (set by route handlers / RSC code that knows the place)
 *   2. `cf-timezone` (Cloudflare edge hint)
 *   3. UTC fallback — surfaced clearly so we never show a misleading "local time"
 *      against a place we couldn't geo-resolve.
 *
 * Components rendering forecast hours/sunrise should usually pass the place's IANA
 * zone explicitly via `Intl.DateTimeFormat({ timeZone })` — this default is just the
 * fallback for top-level layouts and SSR errors.
 */
export default getRequestConfig(async ({ locale }) => {
  const negotiated = negotiateLocale(locale);
  const h = await headers();
  const timeZone =
    h.get('x-weatherlyx-tz') ||
    h.get('cf-timezone') ||
    'UTC';

  // Note: don't re-set `locale` — next-intl already has it from the routing layer.
  // The shared `messages` map is a nested catalog; next-intl accepts nested
  // shapes, so we relax the type through `unknown` to satisfy strict-mode TS.
  return {
    messages: messages[negotiated] as unknown as Record<string, string>,
    timeZone,
    now: new Date(),
  };
});
