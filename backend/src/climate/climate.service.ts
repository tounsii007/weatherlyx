import { Injectable, Logger } from '@nestjs/common';

import { RedisService } from '../cache/redis.service.js';

export interface ClimateNormal {
  /** Mean daily-low for this calendar day over the baseline window (°C). */
  normalMin: number;
  /** Mean daily-high for this calendar day over the baseline window (°C). */
  normalMax: number;
  /** Number of historical days that fed the average. */
  samples: number;
  /** Human-readable baseline span, e.g. "2014–2024". */
  baseline: string;
}

/**
 * Climate normals — the "today vs. the last decade" context layer.
 *
 * One archive call pulls ~11 years of daily highs/lows for the point; we keep
 * only the days within ±3 of today's calendar day and average them. That gives
 * a robust local normal without the 30-separate-calls cost of the premium
 * climatology path. Cached 30 days per (lat, lon, MM-DD) — climate barely moves
 * day to day, and the window is immutable history.
 *
 * Deliberately NOT premium-gated: a one-line "5° warmer than usual" is a free
 * hook, and the heavy multi-decade detail stays behind /premium/historical.
 */
@Injectable()
export class ClimateService {
  private readonly log = new Logger(ClimateService.name);
  private readonly base = process.env['OPEN_METEO_ARCHIVE_BASE'] ?? 'https://archive-api.open-meteo.com';

  constructor(private readonly redis: RedisService) {}

  async normalForToday(lat: number, lon: number): Promise<ClimateNormal | null> {
    const now = new Date();
    const mmdd = `${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
    const key = `climnorm:${lat.toFixed(2)}:${lon.toFixed(2)}:${mmdd}`;

    const cached = await this.redis.get<ClimateNormal>(key);
    if (cached) return cached;

    const endYear = now.getUTCFullYear() - 1;
    const startYear = endYear - 10; // 11 complete years
    const sp = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      start_date: `${startYear}-01-01`,
      end_date: `${endYear}-12-31`,
      daily: 'temperature_2m_min,temperature_2m_max',
      timezone: 'UTC',
    });

    let j: { daily?: { time?: string[]; temperature_2m_min?: number[]; temperature_2m_max?: number[] } };
    try {
      const r = await fetch(`${this.base}/v1/archive?${sp}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`archive ${r.status}`);
      j = (await r.json()) as typeof j;
    } catch (e) {
      this.log.debug(`climate normal fetch failed: ${(e as Error).message}`);
      return null;
    }

    const times = j.daily?.time ?? [];
    const mins = j.daily?.temperature_2m_min ?? [];
    const maxs = j.daily?.temperature_2m_max ?? [];
    const target = dayOfYear(now);

    let sumMin = 0;
    let sumMax = 0;
    let n = 0;
    for (let i = 0; i < times.length; i++) {
      const d = new Date(`${times[i]}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) continue;
      if (circularDayDistance(dayOfYear(d), target) > 3) continue;
      const lo = mins[i];
      const hi = maxs[i];
      if (typeof lo !== 'number' || typeof hi !== 'number') continue;
      sumMin += lo;
      sumMax += hi;
      n++;
    }

    if (n < 5) return null; // not enough history to be meaningful

    const out: ClimateNormal = {
      normalMin: Math.round((sumMin / n) * 10) / 10,
      normalMax: Math.round((sumMax / n) * 10) / 10,
      samples: n,
      baseline: `${startYear}–${endYear}`,
    };
    await this.redis.set(key, out, 30 * 86_400);
    return out;
  }
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function dayOfYear(d: Date): number {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const here = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.floor((here - start) / 86_400_000);
}

/** Distance in days between two days-of-year, wrapping across the year boundary. */
function circularDayDistance(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, 365 - diff);
}
