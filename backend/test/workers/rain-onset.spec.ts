import type { MinutelyPoint } from '@weatherlyx/shared';
import { describe, expect, it } from 'vitest';

import { detectRainOnset } from '../../src/workers/rain-onset.js';

/** Build a minute series anchored to `t0`, one step per `stepMin` minutes. */
function series(t0: number, mmPerStep: number[], stepMin = 15): MinutelyPoint[] {
  return mmPerStep.map((mm, i) => ({
    time: new Date(t0 + i * stepMin * 60_000).toISOString(),
    precipitationMm: mm,
    precipitationProbability: null,
  }));
}

describe('detectRainOnset', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');

  it('returns null for an empty series', () => {
    expect(detectRainOnset([], now)).toBeNull();
  });

  it('returns null when it stays dry across the whole window', () => {
    const s = series(now, [0, 0, 0, 0]);
    expect(detectRainOnset(s, now)).toBeNull();
  });

  it('detects a dry→wet transition within the lookahead window', () => {
    // dry now, dry at +15, wet at +30
    const s = series(now, [0, 0, 0.6]);
    const onset = detectRainOnset(s, now);
    expect(onset).not.toBeNull();
    expect(onset!.minutes).toBe(30);
    expect(onset!.atMs).toBe(now + 30 * 60_000);
  });

  it('rounds up imminent onset to at least 1 minute', () => {
    // first future step is only 30s out
    const s: MinutelyPoint[] = [
      { time: new Date(now - 60_000).toISOString(), precipitationMm: 0, precipitationProbability: null },
      { time: new Date(now + 30_000).toISOString(), precipitationMm: 0.5, precipitationProbability: null },
    ];
    const onset = detectRainOnset(s, now);
    expect(onset!.minutes).toBe(1);
  });

  it('returns null when it is already raining at the head of the series', () => {
    // current step (at now) is already wet → not a *start* event
    const s = series(now, [0.8, 1.2, 0.4]);
    expect(detectRainOnset(s, now)).toBeNull();
  });

  it('returns null when rain only begins beyond the lookahead window', () => {
    // dry until +45 min, which is past the default 30-min horizon
    const s = series(now, [0, 0, 0, 0.7]);
    expect(detectRainOnset(s, now)).toBeNull();
  });

  it('ignores trace precipitation below the wet threshold', () => {
    // 0.05 mm/h mist never crosses the 0.1 floor
    const s = series(now, [0, 0.05, 0.05]);
    expect(detectRainOnset(s, now)).toBeNull();
  });

  it('uses the most recent past step to decide "dry now" when series starts in the past', () => {
    // last past step (at now-15) is dry, next step (+15) is wet → fire
    const s: MinutelyPoint[] = [
      { time: new Date(now - 15 * 60_000).toISOString(), precipitationMm: 0, precipitationProbability: null },
      { time: new Date(now + 15 * 60_000).toISOString(), precipitationMm: 0.9, precipitationProbability: null },
    ];
    const onset = detectRainOnset(s, now);
    expect(onset!.minutes).toBe(15);
  });
});
