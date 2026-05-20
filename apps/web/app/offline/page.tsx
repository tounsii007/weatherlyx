import { WifiOff } from 'lucide-react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Offline · WeatherlyX',
};

/**
 * Offline shell — served by the service worker when navigation fails.
 *
 * Kept dependency-free (no UI package imports, no client JS) so the SW can
 * precache a single small HTML page and serve it instantly without code split
 * chunks needing to be fetched from the network.
 */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6">
      <div className="text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-white/10 bg-white/5 text-muted-fg backdrop-blur-glass">
          <WifiOff className="h-8 w-8" strokeWidth={1.5} aria-hidden />
        </div>
        <h1 className="mt-5 font-display text-fluid-2xl font-semibold tracking-tight-xx">
          You&apos;re offline
        </h1>
        <p className="mt-2 text-fluid-sm text-muted-fg">
          The last forecast you opened is still available — open the home tab to see it.
          Updates will reach you again as soon as you&apos;re back online.
        </p>
      </div>
    </main>
  );
}
