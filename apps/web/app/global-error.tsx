'use client';

import { useEffect } from 'react';

/**
 * Last-ditch error boundary for failures in the **root** layout / providers,
 * where the locale-specific `error.tsx` can no longer help.
 *
 * Because this replaces the whole document including <html>, it must render
 * its own <html>/<body> shells — Next.js documents this requirement.
 */
export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error('[root-error]', error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#0a0f1c', color: '#fff', fontFamily: 'system-ui' }}>
        <main style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ maxWidth: 420, textAlign: 'center' }}>
            <h1 style={{ fontSize: 24, marginBottom: 12 }}>WeatherlyX is temporarily offline</h1>
            <p style={{ fontSize: 14, opacity: 0.8 }}>
              We hit an unexpected error. Reload the page or try again in a moment.
            </p>
            {error.digest ? (
              <p style={{ fontSize: 11, opacity: 0.5, marginTop: 16, fontFamily: 'ui-monospace, SFMono-Regular, monospace' }}>
                ref: {error.digest}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: 24,
                padding: '10px 20px',
                borderRadius: 999,
                border: 0,
                background: '#0ea5e9',
                color: '#fff',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
