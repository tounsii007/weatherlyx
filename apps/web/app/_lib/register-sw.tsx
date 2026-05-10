'use client';

import { useEffect } from 'react';

/**
 * Registers the public/sw.js service worker on first paint. Defers until window
 * is fully loaded so it doesn't compete with hydration. The SW itself implements
 * stale-while-revalidate for `/api/v1/weather` and a precache offline shell.
 */
export function RegisterSW() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') return;
    const onLoad = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {/* ignore */});
    };
    if (document.readyState === 'complete') onLoad();
    else window.addEventListener('load', onLoad, { once: true });
    return () => window.removeEventListener('load', onLoad);
  }, []);
  return null;
}
