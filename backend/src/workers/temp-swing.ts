/**
 * Pure helpers for the temperature-swing sender and the shared quiet-hours
 * gate, kept side-effect-free so they can be unit-tested without booting a Nest
 * context / Redis / Postgres — exactly like `rain-onset.ts`.
 */

/** Minimum |Δhigh| (°C, tomorrow vs today) that counts as a notable swing. A
 *  ~6° jump is the threshold where people actually change what they wear /
 *  plan; smaller wobbles are noise and would train users to ignore the ping. */
export const SWING_THRESHOLD_C = Number(process.env['TEMP_SWING_THRESHOLD_C'] ?? 6);

export interface TempSwing {
  /** Signed change tomorrow − today, rounded to whole degrees. */
  deltaC: number;
  /** `true` when tomorrow is the warmer day. */
  warmer: boolean;
  /** Rounded whole-degree highs used in the message. */
  todayC: number;
  tomorrowC: number;
}

/**
 * Decide whether tomorrow's high swings far enough from today's to be worth a
 * notification.
 *
 * Compares the two daily highs in °C (the canonical unit the router returns).
 * Returns the rounded deltas + direction when |Δ| ≥ SWING_THRESHOLD_C, else
 * null (no swing, or a value we couldn't read). Rounding happens *before* the
 * threshold test so the number we surface ("18°→24°", Δ6) always agrees with
 * the gate — no "fired at 5.6° but displayed 6°" mismatches.
 */
export function detectTempSwing(
  todayHighC: number | null | undefined,
  tomorrowHighC: number | null | undefined,
): TempSwing | null {
  if (todayHighC == null || tomorrowHighC == null) return null;
  if (!Number.isFinite(todayHighC) || !Number.isFinite(tomorrowHighC)) return null;

  const todayC = Math.round(todayHighC);
  const tomorrowC = Math.round(tomorrowHighC);
  const deltaC = tomorrowC - todayC;
  if (Math.abs(deltaC) < SWING_THRESHOLD_C) return null;

  return { deltaC, warmer: deltaC > 0, todayC, tomorrowC };
}

/**
 * Is the given local hour inside a sub's quiet-hours window?
 *
 * `from`/`to` are local hours (0–23, inclusive of `from`, exclusive of `to`),
 * e.g. 22→7 means "10pm up to but not including 7am". A window that wraps past
 * midnight (from > to) is handled by OR-ing the two halves. `from === to` is
 * treated as an empty window (never quiet) rather than all-day-quiet, so a
 * mis-set 0→0 can't silently mute every notification.
 *
 * Returns false (never quiet) whenever either bound is missing or out of range,
 * so an un-configured sub is always notifiable.
 */
export function isQuietHour(
  localHour: number,
  from: number | null | undefined,
  to: number | null | undefined,
): boolean {
  if (from == null || to == null) return false;
  if (!inRange(from) || !inRange(to) || !inRange(localHour)) return false;
  if (from === to) return false; // empty window
  return from < to
    ? localHour >= from && localHour < to // same-day window
    : localHour >= from || localHour < to; // wraps past midnight
}

function inRange(h: number): boolean {
  return Number.isInteger(h) && h >= 0 && h <= 23;
}
