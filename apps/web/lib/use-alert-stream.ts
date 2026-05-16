'use client';

import { useEffect, useState } from 'react';

export interface LiveAlert {
  id: string;
  source: string;
  severity: 'minor' | 'moderate' | 'severe' | 'extreme' | 'unknown';
  category: string;
  certainty: string;
  startsAt: string;
  endsAt: string | null;
  headline: string;
  body: string;
  areas: string[];
}

/**
 * Subscribe to the backend `/v1/alerts/stream` Server-Sent Events feed.
 *
 * The browser EventSource handles reconnection with exponential backoff out
 * of the box, so we don't need a heavy WebSocket library. We hold the last
 * N alerts in state so a user who just opened the tab still sees the
 * recent ones; older ones fall off the end.
 *
 * `max` keeps the buffer bounded so a noisy region doesn't grow the array
 * unbounded across a long-lived session.
 */
export function useAlertStream({ max = 20 }: { max?: number } = {}): {
  alerts: LiveAlert[];
  connected: boolean;
} {
  const [alerts, setAlerts] = useState<LiveAlert[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? '';
    const url = `${apiBase}/v1/alerts/stream`;
    let es: EventSource | null = null;
    try {
      es = new EventSource(url, { withCredentials: false });
    } catch {
      return;
    }
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.addEventListener('alert', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as LiveAlert;
        setAlerts((prev) => [data, ...prev.filter((a) => a.id !== data.id)].slice(0, max));
      } catch {
        /* ignore malformed payloads */
      }
    });
    return () => {
      es?.close();
      setConnected(false);
    };
  }, [max]);

  return { alerts, connected };
}
