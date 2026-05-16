import * as Sentry from '@sentry/node';

/**
 * Sentry bootstrap — called once from main.ts before the app spins up.
 *
 * No-op when SENTRY_DSN isn't set, so dev environments stay quiet. The PII
 * scrubber mirrors the pino redact paths AND the audit_log redactMeta()
 * rules so the three telemetry channels (logs / Sentry / audit) can't end
 * up disagreeing about which secrets are safe to send.
 */

/** Matchers for HTTP headers that always contain secrets. */
const REDACT_HEADER_RX = /(authorization|cookie|x-firebase-appcheck|x-api-key|x-csrf-token|stripe-signature)/i;

/** Matchers for query-string keys that contain secrets or PII. */
const REDACT_QS_KEYS = new Set(['token', 'access_token', 'refresh_token', 'apikey', 'api_key', 'secret', 'email', 'password']);

function scrubQueryString(qs: string): string {
  if (!qs) return qs;
  try {
    const url = new URL(`http://x/?${qs.startsWith('?') ? qs.slice(1) : qs}`);
    let changed = false;
    for (const key of [...url.searchParams.keys()]) {
      if (REDACT_QS_KEYS.has(key.toLowerCase())) {
        url.searchParams.set(key, '[Redacted]');
        changed = true;
      }
    }
    return changed ? url.search.replace(/^\?/, '') : qs;
  } catch {
    return qs;
  }
}

function scrubMessageForEmail(msg: string | undefined): string | undefined {
  if (!msg) return msg;
  // RFC 5322 covers most of the universe — this is a deliberately loose
  // regex tuned to avoid both false positives in stack traces and false
  // negatives on common patterns.
  return msg.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]');
}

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
      // Request body and cookies — never useful in Sentry, always risky.
      if (event.request?.data) event.request.data = '[Redacted]';
      if (event.request?.cookies) event.request.cookies = '[Redacted]' as unknown as typeof event.request.cookies;
      // Header allowlist via known-bad list.
      if (event.request?.headers) {
        for (const k of Object.keys(event.request.headers)) {
          if (REDACT_HEADER_RX.test(k)) event.request.headers[k] = '[Redacted]';
        }
      }
      // Query string can carry api keys (legacy patterns) and email.
      if (typeof event.request?.query_string === 'string') {
        event.request.query_string = scrubQueryString(event.request.query_string);
      }
      // Loose email regex on top-level message + exception messages — a
      // 'user X not found' breadcrumb that happens to splat the email is
      // the most common accidental leak. scrubMessageForEmail() never
      // returns undefined when the input is a non-empty string but TS
      // can't narrow that, so the local assignment keeps strict mode happy.
      if (event.message) {
        const scrubbedMsg = scrubMessageForEmail(event.message);
        if (scrubbedMsg !== undefined) event.message = scrubbedMsg;
      }
      for (const ex of event.exception?.values ?? []) {
        if (ex.value) {
          const scrubbedEx = scrubMessageForEmail(ex.value);
          if (scrubbedEx !== undefined) ex.value = scrubbedEx;
        }
      }
      for (const bc of event.breadcrumbs ?? []) {
        if (typeof bc.message === 'string') {
          const scrubbed = scrubMessageForEmail(bc.message);
          if (scrubbed !== undefined) bc.message = scrubbed;
        }
      }
      // user.email never goes — id is enough for support correlation.
      if (event.user?.email) delete event.user.email;
      return event;
    },
  });
}

export { Sentry };
