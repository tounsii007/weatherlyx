import type { MinutelyPoint } from '@weatherlyx/shared';

/**
 * Pure rain-onset detection for the rain-start sender, kept side-effect-free so
 * it can be unit-tested without booting a Nest context / Redis / Postgres.
 */

/** Precip rate (mm/h) at or above which a nowcast step counts as "wet". 0.1 is
 *  the conventional trace-rain floor — below it is mist that never wets the
 *  ground and would generate false "rain starting" pings. */
export const WET_THRESHOLD_MMH = Number(process.env['RAIN_START_WET_MMH'] ?? 0.1);
/** Only fire if rain begins within this many minutes — keeps the alert tight
 *  and actionable ("grab an umbrella now"), not a vague far-future heads-up. */
export const LOOKAHEAD_MIN = Number(process.env['RAIN_START_LOOKAHEAD_MIN'] ?? 30);

/**
 * Find a dry→wet transition in the minute nowcast.
 *
 * Returns the minutes-from-now and absolute timestamp of the first wet step,
 * but only when:
 *   - the series is currently dry (the step at/just-before "now" is below the
 *     wet threshold) — otherwise it's already raining, not *starting*; and
 *   - that first wet step falls within LOOKAHEAD_MIN minutes.
 *
 * Returns null when there's no series, it's already wet, or rain only starts
 * beyond the lookahead window.
 */
export function detectRainOnset(
  series: MinutelyPoint[],
  nowMs: number = Date.now(),
): { minutes: number; atMs: number } | null {
  if (series.length === 0) return null;

  const steps = series
    .map((p) => ({ atMs: new Date(p.time).getTime(), mm: p.precipitationMm }))
    .filter((s) => Number.isFinite(s.atMs))
    .sort((a, b) => a.atMs - b.atMs);
  if (steps.length === 0) return null;

  // Are we dry right now? Use the most recent step at or before now; if the
  // whole series is in the future, fall back to its first step.
  const past = steps.filter((s) => s.atMs <= nowMs);
  const currentMm = (past.length > 0 ? past[past.length - 1]! : steps[0]!).mm;
  if (currentMm >= WET_THRESHOLD_MMH) return null; // already raining

  const horizonMs = nowMs + LOOKAHEAD_MIN * 60_000;
  for (const s of steps) {
    if (s.atMs <= nowMs) continue;       // only look forward
    if (s.atMs > horizonMs) break;       // past the lookahead window
    if (s.mm >= WET_THRESHOLD_MMH) {
      // Round up so "in ~1 min" rather than "~0 min" for an imminent step.
      const minutes = Math.max(1, Math.ceil((s.atMs - nowMs) / 60_000));
      return { minutes, atMs: s.atMs };
    }
  }
  return null;
}
