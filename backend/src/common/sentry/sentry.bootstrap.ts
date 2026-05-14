import * as Sentry from '@sentry/node';

/**
 * Sentry bootstrap — called once from main.ts before the app spins up.
 *
 * No-op when SENTRY_DSN isn't set, so dev environments stay quiet. PII scrubber
 * mirrors the pino redact paths so the two log/telemetry channels can't leak
 * different secrets.
 */
export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    ...(process.env.SENTRY_RELEASE ? { release: process.env.SENTRY_RELEASE } : {}),
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
    profilesSampleRate: 0,
    integrations: [Sentry.httpIntegration()],
    beforeSend(event) {
      // Drop request body — we already redact at log level; do the same here.
      if (event.request?.data) event.request.data = '[Redacted]';
      if (event.request?.cookies) event.request.cookies = '[Redacted]' as unknown as typeof event.request.cookies;
      if (event.request?.headers) {
        for (const k of Object.keys(event.request.headers)) {
          if (/(authorization|cookie|x-firebase-appcheck|x-api-key)/i.test(k)) {
            event.request.headers[k] = '[Redacted]';
          }
        }
      }
      return event;
    },
  });
}

export { Sentry };
