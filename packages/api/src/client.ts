import {
  WeatherResponseSchema,
  PlaceSuggestionSchema,
  type WeatherResponse,
  type PlaceSuggestion,
  type Units,
} from '@weatherlyx/shared';
import ky, { HTTPError, type KyInstance } from 'ky';

/** Thrown by `createCheckoutSession()` when the server reports Stripe is not
 *  configured (HTTP 503). Lets the UI distinguish "billing off" from a
 *  transient error. */
export class BillingUnconfiguredError extends Error {
  constructor() {
    super('billing_unconfigured');
    this.name = 'BillingUnconfiguredError';
  }
}

/** True when `err` is a ky HTTPError carrying the given response status. */
function isHttpStatus(err: unknown, status: number): boolean {
  return err instanceof HTTPError && err.response.status === status;
}

export interface ClimateNormal {
  normalMin: number;
  normalMax: number;
  samples: number;
  baseline: string;
}

/** Subset of the authenticated profile returned by `GET /v1/me`. */
export interface MeProfile {
  id: string;
  email: string;
  locale: string;
  units: string;
  tier: 'free' | 'premium' | string;
  premium_since: string | null;
  created_at: string;
}

export interface WeatherlyClientConfig {
  baseUrl: string;
  /** Bearer token (optional). Mobile passes a long-lived refresh-issued JWT. */
  getAccessToken?: () => string | null | Promise<string | null>;
  /** Per-request timeout in ms. Default 8000. */
  timeoutMs?: number;
  /** Locale, e.g. "de", "ar". */
  locale?: string;
  /** Units overrides. Defaults applied on the server when omitted. */
  units?: Partial<Units>;
}

/**
 * Lightweight typed client for the WeatherlyX API.
 * Validates responses with Zod so consumers never see provider-specific drift.
 */
export class WeatherlyClient {
  private http: KyInstance;
  constructor(private cfg: WeatherlyClientConfig) {
    this.http = ky.create({
      prefixUrl: cfg.baseUrl.replace(/\/$/, '') + '/v1',
      timeout: cfg.timeoutMs ?? 8000,
      retry: { limit: 2, methods: ['get'] },
      hooks: {
        beforeRequest: [
          async (req) => {
            req.headers.set('accept-language', cfg.locale ?? 'en');
            if (cfg.getAccessToken) {
              const token = await cfg.getAccessToken();
              if (token) req.headers.set('authorization', `Bearer ${token}`);
            }
          },
        ],
      },
    });
  }

  async getWeather(params: {
    lat?: number; lon?: number; placeId?: number; units?: Partial<Units>;
  }): Promise<WeatherResponse> {
    const search = this.buildWeatherSearch(params);
    const json = await this.http.get('weather', { searchParams: search }).json();
    return WeatherResponseSchema.parse(json);
  }

  async searchPlaces(q: string, opts: { lang?: string; limit?: number; near?: { lat: number; lon: number } } = {}): Promise<PlaceSuggestion[]> {
    const search: Record<string, string | number> = {
      q,
      lang: opts.lang ?? this.cfg.locale ?? 'en',
      limit: opts.limit ?? 10,
    };
    if (opts.near) {
      search.lat = opts.near.lat;
      search.lon = opts.near.lon;
    }
    const json = await this.http.get('places/search', { searchParams: search }).json<unknown[]>();
    return json.map((p) => PlaceSuggestionSchema.parse(p));
  }

  async nearbyPlace(lat: number, lon: number): Promise<PlaceSuggestion | null> {
    const json = await this.http
      .get('places/nearby', { searchParams: { lat, lon } })
      .json<unknown>();
    if (!json) return null;
    return PlaceSuggestionSchema.parse(json);
  }

  async aiSummary(input: {
    placeId: number; locale: string; audience?: 'general' | 'commute' | 'family' | 'outdoor';
  }): Promise<{ text: string; ageSeconds: number }> {
    return this.http.post('ai/summary', { json: input }).json();
  }

  /** Decadal climate normal (mean high/low) for today's date at a point.
   *  Returns null when the archive lacks enough history for these coords. */
  async climateNormal(lat: number, lon: number): Promise<ClimateNormal | null> {
    const json = await this.http
      .get('climate/normal', { searchParams: { lat, lon } })
      .json<{ normal: ClimateNormal | null }>();
    return json.normal ?? null;
  }

  /**
   * Authenticated profile + tier for the current user (`GET /v1/me`).
   *
   * Sends credentials so the web's cookie session authenticates; mobile/native
   * callers authenticate via the bearer token from `getAccessToken`. Returns
   * `null` on 401 (signed-out) so callers can treat "anonymous" as a normal
   * state rather than an error.
   */
  async getMe(): Promise<MeProfile | null> {
    try {
      return await this.http.get('me', { credentials: 'include' }).json<MeProfile>();
    } catch (e) {
      if (isHttpStatus(e, 401)) return null;
      throw e;
    }
  }

  /**
   * Create a Stripe Checkout Session for the premium plan
   * (`POST /v1/billing/checkout-session`) and return the hosted URL to redirect
   * to. Auth required.
   *
   * Throws a tagged {@link BillingUnconfiguredError} on a 503 so the UI can
   * show a "billing unavailable" message instead of a generic failure.
   */
  async createCheckoutSession(): Promise<{ url: string }> {
    try {
      return await this.http
        .post('billing/checkout-session', { credentials: 'include' })
        .json<{ url: string }>();
    } catch (e) {
      if (isHttpStatus(e, 503)) throw new BillingUnconfiguredError();
      throw e;
    }
  }

  raw(): KyInstance {
    return this.http;
  }

  private buildWeatherSearch(p: {
    lat?: number; lon?: number; placeId?: number; units?: Partial<Units>;
  }): Record<string, string | number> {
    const q: Record<string, string | number> = {};
    if (p.placeId !== undefined) q.placeId = p.placeId;
    else if (p.lat !== undefined && p.lon !== undefined) {
      q.lat = p.lat;
      q.lon = p.lon;
    } else throw new Error('weatherly: getWeather requires either placeId or lat+lon');

    const units = { ...this.cfg.units, ...p.units };
    for (const [k, v] of Object.entries(units)) if (v) q[`units.${k}`] = v;
    return q;
  }
}

export function createClient(cfg: WeatherlyClientConfig): WeatherlyClient {
  return new WeatherlyClient(cfg);
}
