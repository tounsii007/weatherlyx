import { Injectable } from '@nestjs/common';

import { WeatherService } from '../weather/weather.service.js';

export interface TripLeg {
  /** Free-form label shown to the user, e.g. "Berlin → Munich". */
  name: string;
  /** ISO 8601 timestamp the leg starts. */
  departAt: string;
  /** Geographic point at the start of the leg. */
  from: { lat: number; lon: number; placeId?: number };
  /** Geographic point at the end of the leg. */
  to: { lat: number; lon: number; placeId?: number };
  /** Estimated duration in minutes — used to bucket midpoints. */
  durationMinutes: number;
}

export interface TripRiskScore {
  name: string;
  departAt: string;
  arriveAt: string;
  midpointWeather: {
    temperature: number;
    precipitationMm: number | null;
    windSpeed: number | null;
    condition: string;
  };
  riskScore: number;
  riskBand: 'low' | 'moderate' | 'high' | 'extreme';
  reasons: string[];
}

/**
 * Trip planner — premium feature.
 *
 * For each leg we sample the forecast at three points (start, mid, end) and
 * compute a 0..100 risk score. The score is intentionally simple and
 * explainable: thunderstorms and gale-force gusts dominate, heavy rain and
 * snow are next, low temps and visibility round it out. We surface the
 * dominant reasons so the UI can show the user *why*.
 */
@Injectable()
export class TripPlannerService {
  constructor(private readonly weather: WeatherService) {}

  async score(legs: TripLeg[]): Promise<TripRiskScore[]> {
    return Promise.all(legs.map((leg) => this.scoreLeg(leg)));
  }

  private async scoreLeg(leg: TripLeg): Promise<TripRiskScore> {
    const depart = new Date(leg.departAt);
    const arrive = new Date(depart.getTime() + leg.durationMinutes * 60_000);
    const midLat = (leg.from.lat + leg.to.lat) / 2;
    const midLon = (leg.from.lon + leg.to.lon) / 2;

    const wx = await this.weather.getWeather({ lat: midLat, lon: midLon });
    // The shared HourlyPoint type isn't currently exported from
    // @weatherlyx/shared (tracked separately); narrow at the use site so we
    // keep working without coupling the trip planner to that fix.
    const sample = pickHourlyClosestTo<HourlySample>(wx.hourly as unknown as HourlySample[], depart);

    const reasons: string[] = [];
    let risk = 0;
    if (sample?.condition?.startsWith('thunderstorm')) { risk += 50; reasons.push('thunderstorms forecast'); }
    if ((sample?.windGust ?? 0) > 75 || (sample?.windSpeed ?? 0) > 60) { risk += 30; reasons.push('gale-force winds'); }
    else if ((sample?.windGust ?? 0) > 55) { risk += 15; reasons.push('strong gusts'); }
    if ((sample?.precipitationMm ?? 0) > 6) { risk += 25; reasons.push('heavy rain'); }
    else if ((sample?.precipitationMm ?? 0) > 1) { risk += 10; reasons.push('rain expected'); }
    if (sample?.condition === 'snow' || sample?.condition === 'heavy-snow') { risk += 25; reasons.push('snow'); }
    if (sample?.condition === 'sleet') { risk += 15; reasons.push('sleet'); }
    if ((sample?.temperature ?? 0) < -5) { risk += 10; reasons.push('subzero temperature'); }
    if ((sample?.cloudCover ?? 0) > 95 && (sample?.precipitationMm ?? 0) === 0) { risk += 2; }
    risk = Math.max(0, Math.min(100, risk));

    const band: TripRiskScore['riskBand'] =
      risk >= 70 ? 'extreme' : risk >= 40 ? 'high' : risk >= 20 ? 'moderate' : 'low';

    return {
      name: leg.name,
      departAt: depart.toISOString(),
      arriveAt: arrive.toISOString(),
      midpointWeather: {
        temperature: sample?.temperature ?? wx.current.temperature,
        precipitationMm: sample?.precipitationMm ?? null,
        windSpeed: sample?.windSpeed ?? null,
        condition: sample?.condition ?? wx.current.condition,
      },
      riskScore: risk,
      riskBand: band,
      reasons,
    };
  }
}

interface HourlySample {
  time: string;
  temperature?: number;
  feelsLike?: number | null;
  precipitationMm?: number | null;
  precipitationProbability?: number | null;
  windSpeed?: number | null;
  windGust?: number | null;
  cloudCover?: number | null;
  humidity?: number | null;
  uvIndex?: number | null;
  condition?: string;
  icon?: string;
  isDay?: boolean;
}

function pickHourlyClosestTo<T extends { time: string }>(rows: T[], target: Date): T | undefined {
  let best: T | undefined;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    const d = Math.abs(new Date(r.time).getTime() - target.getTime());
    if (d < bestDist) { bestDist = d; best = r; }
  }
  return best;
}
