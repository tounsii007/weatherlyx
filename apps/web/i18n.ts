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
export default getRequestConfig(async ({ requestLocale }) => {
  // next-intl 4 changed the param from `locale` (auto-resolved from segment) to
  // `requestLocale` (a Promise we must await + validate).  We still negotiate
  // against the SUPPORTED_LOCALES list so a malformed prefix falls back to
  // `defaultLocale` instead of crashing.
  const raw = await requestLocale;
  const negotiated = negotiateLocale(raw);
  const h = await headers();
  const timeZone =
    h.get('x-weatherlyx-tz') ||
    h.get('cf-timezone') ||
    'UTC';

  // The shared `messages` map is a nested catalog; next-intl accepts nested
  // shapes, so we relax the type through `unknown` to satisfy strict-mode TS.
  return {
    locale: negotiated,
    messages: messages[negotiated] as unknown as Record<string, string>,
    timeZone,
    now: new Date(),
  };
});
