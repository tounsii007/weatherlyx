/**
 * Web Push subscription helpers.
 *
 * Modern flow:
 *   1. Soft-prompt UI explains *why* we want to notify the user.
 *   2. User clicks "Yes" → we call Notification.requestPermission().
 *   3. On granted → we register the service worker, fetch the VAPID public
 *      key from the backend, push.subscribe(), and POST the subscription to
 *      /v1/me/push/subscribe.
 *
 * Browsers permanently remember 'denied'; calling requestPermission() again
 * in that state is a no-op. The soft-prompt avoids that dead-end on first
 * encounter.
 */

const VAPID_KEY_ENDPOINT = '/v1/me/push/vapid-public-key';
const SUBSCRIBE_ENDPOINT = '/v1/me/push/subscribe';

export type PushState =
  | 'unsupported'
  | 'default'
  | 'denied'
  | 'granted-no-sub'
  | 'subscribed';

export async function readPushState(): Promise<PushState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'default') return 'default';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'subscribed' : 'granted-no-sub';
}

/**
 * Request permission + subscribe + POST to backend. Idempotent — if the user
 * already has a subscription we reuse it and just re-send it to the API in
 * case the row was lost in a prior session.
 */
export async function enablePush({
  apiBaseUrl,
  placeId,
  authToken,
  types,
  quietFrom,
  quietTo,
}: {
  apiBaseUrl: string;
  placeId: number;
  authToken?: string;
  /** The full notification-type set this device opts into. A mix of alert
   *  severities ('minor'|'moderate'|'severe'|'extreme') — the fan-out matches
   *  `severity = ANY(types)` — and sender types ('daily','rain','tempswing')
   *  consumed by the summary / rain-start / temp-swing workers. Defaults to the
   *  loud severities. */
  types?: string[];
  /** Optional local quiet-hours window (0–23, from inclusive → to exclusive,
   *  wraps past midnight when from > to). Send both or neither. */
  quietFrom?: number | null;
  quietTo?: number | null;
}): Promise<{ ok: boolean; reason?: string }> {
  if (typeof window === 'undefined') return { ok: false, reason: 'no-window' };
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return { ok: false, reason: 'unsupported' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: `permission-${permission}` };

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const keyRes = await fetch(`${apiBaseUrl}${VAPID_KEY_ENDPOINT}`);
    if (!keyRes.ok) return { ok: false, reason: 'vapid-fetch-failed' };
    const { publicKey } = (await keyRes.json()) as { publicKey: string };
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (authToken) headers.authorization = `Bearer ${authToken}`;
  // Only send a quiet-hours window when both bounds are present — the backend
  // rejects a half-set window, and omitting them keeps "no quiet hours".
  const quiet =
    typeof quietFrom === 'number' && typeof quietTo === 'number'
      ? { quietFrom, quietTo }
      : {};
  const res = await fetch(`${apiBaseUrl}${SUBSCRIBE_ENDPOINT}`, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      platform: 'web',
      token: JSON.stringify(sub.toJSON()),
      placeId,
      types: types && types.length > 0 ? types : ['severe', 'extreme'],
      ...quiet,
    }),
  });
  if (!res.ok) return { ok: false, reason: `backend-${res.status}` };
  return { ok: true };
}

export async function disablePush(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  await sub?.unsubscribe();
}

/** Convert the VAPID public key (URL-safe base64) into the Uint8Array the
 *  PushManager.subscribe() API requires. */
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
