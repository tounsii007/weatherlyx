'use client';

import { useEffect } from 'react';

import { initSentryClient } from './sentry.client';

import { startAutoDrain } from '@/lib/outbox';


/**
 * Registers the public/sw.js service worker on first paint, boots the Sentry
 * browser SDK, and starts the offline mutation-outbox drain loop. All
 * deferred until window load so they don't compete with hydration.
 */
export function RegisterSW() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Sentry first — we want errors from SW registration captured.
    initSentryClient();

    // Outbox auto-drain — runs once now, on every 'online' event, and on a
    // 60-second timer as a backstop. Mutations queued offline will replay
    // automatically once connectivity returns.
    const stopDrain = startAutoDrain();

    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') {
      return stopDrain;
    }
    const onLoad = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {/* ignore */});
    };
    if (document.readyState === 'complete') onLoad();
    else window.addEventListener('load', onLoad, { once: true });
    return () => {
      window.removeEventListener('load', onLoad);
      stopDrain();
    };
  }, []);
  return null;
}
