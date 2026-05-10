'use client';

import { useEffect } from 'react';

import { initSentryClient } from './sentry.client';

/**
 * Registers the public/sw.js service worker on first paint AND boots the Sentry
 * browser SDK. Both deferred until window load so they don't compete with hydration.
 */
export function RegisterSW() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Sentry first — we want errors from SW registration captured.
    initSentryClient();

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
