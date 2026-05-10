import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Offline · WeatherlyX',
};

/**
 * Offline shell — served by the service worker when navigation fails.
 * Intentionally minimal so it precaches small.
 */
export default function OfflinePage() {
  return (
    <main className="min-h-dvh flex items-center justify-center px-6">
      <div className="max-w-sm text-center space-y-3">
        <h1 className="text-2xl font-medium">You're offline</h1>
        <p className="text-sm opacity-75">
          The last forecast you opened is still available — open the home tab to see it.
        </p>
      </div>
    </main>
  );
}
