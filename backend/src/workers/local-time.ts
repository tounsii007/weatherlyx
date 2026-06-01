/**
 * Pure local-time helpers shared by the morning senders (daily-summary,
 * temp-swing) and the quiet-hours gate (all three senders). Side-effect-free so
 * they can be unit-tested without a Nest context.
 *
 * Both derive the wall-clock at an IANA timezone via `Intl` so there's no
 * timezone-library dependency.
 */

/** Local hour-of-day (0–23) for an IANA timezone. Returns -1 for an unknown
 *  zone so a caller's `hour === SEND_HOUR` gate simply never matches (safe skip)
 *  rather than throwing. */
export function localHourIn(timezone: string, now: Date = new Date()): number {
  try {
    const hh = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, hour: '2-digit', hour12: false,
    }).format(now);
    // '24' is emitted by some engines for midnight — normalize to 0.
    const n = Number(hh);
    return Number.isFinite(n) ? n % 24 : -1;
  } catch {
    return -1;
  }
}

/** Local calendar date (YYYY-MM-DD) for an IANA timezone. Falls back to the UTC
 *  date for an unknown zone so the dedup key is still stable per day. */
export function localDateIn(timezone: string, now: Date = new Date()): string {
  try {
    // en-CA renders ISO-style YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
