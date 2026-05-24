import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { LocationsService } from './locations.service.js';

const MAX_Q_LENGTH = 80;
const SUPPORTED_LANGS = new Set(['en', 'de', 'fr', 'ar', 'es', 'it', 'tr', 'hi', 'zh', 'pt']);

/** Replace ASCII control chars (C0 range + DEL) with a single space. Done
 *  with a charCodeAt loop instead of a regex so the eslint
 *  `no-control-regex` rule stays on for the rest of the codebase. */
function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    out += (c < 0x20 || c === 0x7f) ? ' ' : input[i];
  }
  return out;
}

/** Strip ASCII control chars, collapse whitespace, cap length. Keeps Unicode
 *  letters (so "München", "東京", "القاهرة" all work) while blocking the
 *  abuse vectors (NUL injection, megabyte payloads). */
function sanitizeQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let s = stripControlChars(raw);
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length > MAX_Q_LENGTH) s = s.slice(0, MAX_Q_LENGTH);
  return s;
}

function sanitizeLang(raw: unknown): string {
  if (typeof raw !== 'string') return 'en';
  const v = raw.slice(0, 5).toLowerCase();
  return SUPPORTED_LANGS.has(v) ? v : 'en';
}

@ApiTags('places')
@Controller('places')
export class LocationsController {
  constructor(private readonly svc: LocationsService) {}

  @Get('search')
  @ApiOperation({ summary: 'Autocomplete places worldwide (city / town / village / postcode)' })
  async search(
    @Query('q') rawQ: string,
    @Query('lang') rawLang = 'en',
    @Query('limit') limit = '10',
    @Query('lat') lat?: string,
    @Query('lon') lon?: string,
  ) {
    const q = sanitizeQuery(rawQ);
    if (q.length < 1) throw new BadRequestException('q is required');
    const lang = sanitizeLang(rawLang);
    const near =
      lat != null && lon != null ? { lat: Number(lat), lon: Number(lon) } : undefined;
    if (near && (!Number.isFinite(near.lat) || !Number.isFinite(near.lon))) {
      throw new BadRequestException('lat/lon must be finite numbers');
    }
    return this.svc.search(q, lang, Math.min(20, Math.max(1, Number(limit) || 10)), near);
  }

  @Get('nearby')
  @ApiOperation({ summary: 'Reverse geocode — nearest place within 50 km, with external fallback' })
  async nearby(@Query('lat') lat: string, @Query('lon') lon: string) {
    const la = Number(lat); const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) {
      throw new BadRequestException('lat & lon required');
    }
    if (la < -90 || la > 90 || lo < -180 || lo > 180) {
      throw new BadRequestException('lat/lon out of range');
    }
    // Use nearestOrSynthetic so the BigDataCloud reverse-geocoding fallback
    // kicks in when the local Geonames DB has no place within 50 km.
    // Callers that only want a "null when unknown" answer can filter on
    // `id === 0` (the sentinel for a fully synthetic coords-only entry).
    return this.svc.nearestOrSynthetic(la, lo);
  }

  @Get('top')
  @ApiOperation({ summary: 'Top N most-populated places worldwide — used by web SSG' })
  async top(@Query('limit') limit = '200') {
    return this.svc.top(Math.min(20_000, Math.max(1, Number(limit) || 200)));
  }

  @Get('trending')
  @ApiOperation({ summary: 'Top N places by recent view popularity (rolling 10-min cache)' })
  async trending(@Query('limit') limit = '12') {
    return this.svc.trending(Math.min(50, Math.max(1, Number(limit) || 12)));
  }
}
