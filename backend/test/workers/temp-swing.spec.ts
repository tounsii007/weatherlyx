import { describe, expect, it } from 'vitest';

import { localDateIn, localHourIn } from '../../src/workers/local-time.js';
import { detectTempSwing, isQuietHour } from '../../src/workers/temp-swing.js';

describe('detectTempSwing', () => {
  it('returns null when either high is missing', () => {
    expect(detectTempSwing(null, 20)).toBeNull();
    expect(detectTempSwing(20, null)).toBeNull();
    expect(detectTempSwing(undefined, undefined)).toBeNull();
  });

  it('returns null for non-finite inputs', () => {
    expect(detectTempSwing(Number.NaN, 20)).toBeNull();
    expect(detectTempSwing(20, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('returns null for a sub-threshold change', () => {
    // 18→23 is +5°, below the 6° floor
    expect(detectTempSwing(18, 23)).toBeNull();
  });

  it('flags a warmer day at the threshold', () => {
    const s = detectTempSwing(18, 24); // +6
    expect(s).not.toBeNull();
    expect(s!.warmer).toBe(true);
    expect(s!.deltaC).toBe(6);
    expect(s!.todayC).toBe(18);
    expect(s!.tomorrowC).toBe(24);
  });

  it('flags a colder day for a large drop', () => {
    const s = detectTempSwing(25, 16); // -9
    expect(s).not.toBeNull();
    expect(s!.warmer).toBe(false);
    expect(s!.deltaC).toBe(-9);
  });

  it('rounds highs before testing the threshold so display agrees with the gate', () => {
    // 17.6 → 18, 23.6 → 24 ⇒ Δ6 fires; the raw 6.0 delta would also pass but
    // the rounded numbers (18→24) are what we surface.
    const s = detectTempSwing(17.6, 23.6);
    expect(s).not.toBeNull();
    expect(s!.todayC).toBe(18);
    expect(s!.tomorrowC).toBe(24);
    expect(s!.deltaC).toBe(6);
  });

  it('does not fire when rounding pulls the delta under the threshold', () => {
    // 18.4 → 18, 23.6 → 24 ⇒ rounded Δ6 fires; but 18.6 → 19, 24.4 → 24 ⇒ Δ5 no
    expect(detectTempSwing(18.6, 24.4)).toBeNull();
  });
});

describe('isQuietHour', () => {
  it('is never quiet when a bound is missing', () => {
    expect(isQuietHour(3, null, 7)).toBe(false);
    expect(isQuietHour(3, 22, null)).toBe(false);
    expect(isQuietHour(3, null, null)).toBe(false);
  });

  it('handles a same-day window (from < to), to exclusive', () => {
    // 9 → 17 means 9am..5pm
    expect(isQuietHour(8, 9, 17)).toBe(false);
    expect(isQuietHour(9, 9, 17)).toBe(true); // from is inclusive
    expect(isQuietHour(16, 9, 17)).toBe(true);
    expect(isQuietHour(17, 9, 17)).toBe(false); // to is exclusive
  });

  it('handles a window that wraps past midnight (from > to)', () => {
    // 22 → 7 means 10pm..7am
    expect(isQuietHour(23, 22, 7)).toBe(true);
    expect(isQuietHour(0, 22, 7)).toBe(true);
    expect(isQuietHour(6, 22, 7)).toBe(true);
    expect(isQuietHour(7, 22, 7)).toBe(false); // to exclusive
    expect(isQuietHour(12, 22, 7)).toBe(false);
    expect(isQuietHour(21, 22, 7)).toBe(false);
  });

  it('treats from === to as an empty window (never quiet)', () => {
    expect(isQuietHour(0, 0, 0)).toBe(false);
    expect(isQuietHour(5, 5, 5)).toBe(false);
  });

  it('is never quiet for out-of-range bounds or hour', () => {
    expect(isQuietHour(3, -1, 7)).toBe(false);
    expect(isQuietHour(3, 22, 24)).toBe(false);
    expect(isQuietHour(24, 22, 7)).toBe(false);
    expect(isQuietHour(3.5, 22, 7)).toBe(false);
  });
});

describe('local-time helpers', () => {
  // A fixed instant: 2026-06-01T05:30:00Z.
  const at = new Date('2026-06-01T05:30:00Z');

  it('computes the local hour for a known timezone', () => {
    // UTC 05:30 → 05 in UTC, 07 in Berlin (UTC+2 in June, DST).
    expect(localHourIn('UTC', at)).toBe(5);
    expect(localHourIn('Europe/Berlin', at)).toBe(7);
  });

  it('normalizes midnight to 0', () => {
    // UTC midnight → New York is 20:00 the previous day; pick a zone where it is 0.
    const midnightUtc = new Date('2026-06-01T00:00:00Z');
    expect(localHourIn('UTC', midnightUtc)).toBe(0);
  });

  it('returns -1 for an unknown timezone so the send-hour gate never matches', () => {
    expect(localHourIn('Not/AZone', at)).toBe(-1);
  });

  it('computes the local ISO date, rolling across the date line', () => {
    expect(localDateIn('UTC', at)).toBe('2026-06-01');
    // UTC 05:30 is still 2026-05-31 in Los Angeles (UTC-7).
    expect(localDateIn('America/Los_Angeles', at)).toBe('2026-05-31');
  });

  it('falls back to the UTC date for an unknown timezone', () => {
    expect(localDateIn('Not/AZone', at)).toBe('2026-06-01');
  });
});
