'use client';

import * as Sentry from '@sentry/nextjs';

/** Strip query + hash from a URL string. Keeps the origin + pathname. */
function dropQuery(raw: string): string {
  try {
    const u = new URL(raw, 'https://placeholder.invalid');
    return raw.startsWith('http') ? `${u.origin}${u.pathname}` : u.pathname;
  } catch {
    return raw; // malformed — leave as-is rather than swallow the crumb
  }
}

/**
 * Sentry browser SDK init. Called from RegisterSW component because that's
 * already a client-only entrypoint loaded on every page.
 *
 * No-op when NEXT_PUBLIC_SENTRY_DSN is unset.
 */
let inited = false;
export function initSentryClient(): void {
  if (inited) return;
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  inited = true;
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
    ...(process.env.NEXT_PUBLIC_SENTRY_RELEASE
      ? { release: process.env.NEXT_PUBLIC_SENTRY_RELEASE }
      : {}),
    tracesSampleRate: Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
    replaysSessionSampleRate: 0,        // session replay off — privacy
    replaysOnErrorSampleRate: 0.1,
    beforeSend(event) {
      // Strip query strings from the top-level request URL (may carry
      // place names or lat/lon coordinates via ?q= or ?lat=&lon=).
      if (event.request?.url) {
        event.request.url = dropQuery(event.request.url);
      }

      // Scrub navigation + http breadcrumbs — both record full URLs that can
      // contain user-typed search terms, precise coordinates, or locale paths
      // that encode a city name. We keep the pathname so stack traces and
      // replay timelines stay useful; we only strip the query string.
      //
      // Note: Sentry v8 changed event.breadcrumbs from { values?: Breadcrumb[] }
      // to a plain Breadcrumb[] — access the array directly, not via .values.
      if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.map((b) => {
          if (b.category === 'navigation' && b.data) {
            if (typeof b.data['from'] === 'string') b.data['from'] = dropQuery(b.data['from']);
            if (typeof b.data['to'] === 'string')   b.data['to']   = dropQuery(b.data['to']);
          }
          if (b.category === 'fetch' || b.category === 'xhr') {
            if (typeof b.data?.['url'] === 'string') b.data['url'] = dropQuery(b.data['url']);
          }
          return b;
        });
      }

      return event;
    },
  });
}
