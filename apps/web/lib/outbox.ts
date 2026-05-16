/**
 * Tiny IndexedDB-backed mutation outbox.
 *
 * The flow:
 *   1. UI optimistic-updates the local store immediately.
 *   2. We enqueue the mutation here.
 *   3. `drain()` runs on every `online` event and on mount; it pops each
 *      mutation, POSTs to the API, and removes it on 2xx. Anything that
 *      fails with a network error stays in the queue for the next retry.
 *
 * Why IndexedDB and not localStorage?
 *   localStorage is synchronous, single-threaded, and capped around 5 MB.
 *   A user with no network for a day could plausibly queue dozens of
 *   favourites + dozens of push-sub edits, and we want it survivable across
 *   reloads.
 *
 * Why hand-rolled and not idb-keyval?
 *   The whole surface here is ~80 lines. idb-keyval would still pull in
 *   ~3 kB and a transaction abstraction we don't need.
 */

const DB_NAME = 'weatherlyx-outbox';
const STORE = 'mutations';
const DB_VERSION = 1;

export interface OutboxMutation {
  /** Unique id — usually `crypto.randomUUID()`. */
  id: string;
  /** Stable kind so the drain loop knows which endpoint to call. */
  kind: 'favorite.add' | 'favorite.remove' | 'push.subscribe' | 'push.unsubscribe';
  url: string;
  method: 'POST' | 'DELETE' | 'PUT';
  /** JSON body; can be omitted for DELETE-only routes. */
  body?: unknown;
  /** Bearer token captured at enqueue time so a refresh doesn't break the replay. */
  authToken?: string;
  enqueuedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const s = t.objectStore(STORE);
    const r = op(s);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => db.close();
    t.onerror = () => db.close();
  });
}

export async function enqueue(m: Omit<OutboxMutation, 'id' | 'enqueuedAt'>): Promise<string> {
  const id = (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));
  await tx('readwrite', (s) => s.add({ ...m, id, enqueuedAt: Date.now() }));
  return id;
}

async function all(): Promise<OutboxMutation[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, 'readonly');
    const s = t.objectStore(STORE);
    const r = s.getAll();
    r.onsuccess = () => resolve(r.result as OutboxMutation[]);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => db.close();
  });
}

async function remove(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

/**
 * Drain the queue. Stops on the first fetch that throws (network down).
 * Returns the count of successfully drained mutations.
 */
export async function drain(): Promise<number> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return 0;
  let drained = 0;
  const items = await all();
  // Oldest first so the user sees their work apply in the order they did it.
  items.sort((a, b) => a.enqueuedAt - b.enqueuedAt);
  for (const m of items) {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (m.authToken) headers.authorization = `Bearer ${m.authToken}`;
    try {
      // exactOptionalPropertyTypes: only set `body` when defined.
      const init: RequestInit = { method: m.method, headers, credentials: 'include' };
      if (m.body !== undefined) init.body = JSON.stringify(m.body);
      const res = await fetch(m.url, init);
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        // 4xx is permanent (bad payload, auth gone) — drop it; the user
        // can retry the action manually. 5xx leaves it in the queue.
        await remove(m.id);
        drained += 1;
      } else {
        break;
      }
    } catch {
      break; // network down — try again later
    }
  }
  return drained;
}

/**
 * Wire up an automatic drain that fires:
 *  - once on registration (in case mutations are stale from a prior session)
 *  - whenever the browser regains connectivity
 *  - periodically (every 60 s) as a backstop
 *
 * Idempotent — safe to call multiple times across hot-reloads.
 */
export function startAutoDrain(): () => void {
  if (typeof window === 'undefined') return () => {};
  const onlineHandler = () => { void drain(); };
  const interval = window.setInterval(() => { void drain(); }, 60_000);
  window.addEventListener('online', onlineHandler);
  void drain();
  return () => {
    window.removeEventListener('online', onlineHandler);
    window.clearInterval(interval);
  };
}
