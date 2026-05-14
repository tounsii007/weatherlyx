'use client';

import * as Sentry from '@sentry/nextjs';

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
      // Strip query strings — they sometimes carry place names / coords
      if (event.request?.url) {
        try { event.request.url = new URL(event.request.url).pathname; } catch { /* malformed URL — leave as-is */ }
      }
      return event;
    },
  });
}
