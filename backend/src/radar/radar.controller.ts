import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { RadarService, type RadarFramesResponse } from './radar.service.js';

/**
 * Minimal inline Fastify reply typing — fastify isn't a direct backend dep
 * (it's transitive via @nestjs/platform-fastify and its types aren't
 * re-exported), so we declare only the surface we touch. Mirrors the pattern
 * used in weather-cache.interceptor.ts.
 */
interface RadarReply {
  header: (name: string, value: string) => RadarReply;
  code: (status: number) => RadarReply;
  type: (contentType: string) => RadarReply;
  send: (payload?: unknown) => RadarReply;
}

/**
 * Radar — the secure server-side proxy that lets the mobile app render every
 * map layer without ever holding the OpenWeatherMap key (which can't ship in a
 * client binary) and through one stable, cached contract.
 *
 *   - `GET /v1/radar/frames` — reshaped + Redis-cached RainViewer timeline
 *     (mirrors the web `/api/radar/frames` shape).
 *   - `GET /v1/radar/tiles/:layer/:z/:x/:y` — SSRF-guarded tile proxy for all
 *     five layers (precipitation/satellite via RainViewer `?path=`,
 *     clouds/wind/temperature via OWM with the server-side key).
 */
@ApiTags('radar')
@Controller('radar')
export class RadarController {
  constructor(private readonly svc: RadarService) {}

  @Get('frames')
  @ApiOperation({ summary: 'RainViewer radar/nowcast/satellite frame timeline (cached)' })
  frames(): Promise<RadarFramesResponse> {
    return this.svc.frames();
  }

  /**
   * Secure tile proxy. The handler takes full control of the Fastify reply
   * (`@Res()` without passthrough) so it can stream raw image bytes with the
   * right content-type + CDN cache headers.
   */
  @Get('tiles/:layer/:z/:x/:y')
  @ApiOperation({ summary: 'Secure weather tile proxy (SSRF-guarded)' })
  @ApiParam({ name: 'layer', enum: ['precipitation', 'satellite', 'clouds', 'wind', 'temperature'] })
  async tile(
    @Param('layer') layer: string,
    @Param('z') z: string,
    @Param('x') x: string,
    @Param('y') y: string,
    @Res() reply: RadarReply,
    @Query('path') path?: string,
  ): Promise<void> {
    if (!this.svc.isAllowedLayer(layer)) {
      reply.code(400).send('unknown layer');
      return;
    }

    const zn = this.svc.parseTileCoord(z);
    const xn = this.svc.parseTileCoord(x);
    const yn = this.svc.parseTileCoord(y);
    if (zn === null || xn === null || yn === null) {
      reply.code(400).send('bad coords');
      return;
    }

    const upstream = this.svc.tileUrl(layer, zn, xn, yn, path ?? null);
    if (!upstream) {
      // Either the layer isn't configured (missing OWM key), the coords were
      // out of range for the zoom, or a required frame path was absent/invalid.
      reply.code(404).send('tile unavailable');
      return;
    }

    // Belt-and-braces host + scheme check: even though tileUrl() only builds
    // from hardcoded templates, this catches a future regression where someone
    // forgets to validate a parameter that ends up in the host portion.
    let parsed: URL;
    try {
      parsed = new URL(upstream);
    } catch {
      reply.code(500).send('bad upstream url');
      return;
    }
    if (!this.svc.isAllowedHost(parsed.host) || parsed.protocol !== 'https:') {
      reply.code(500).send('upstream not allowed');
      return;
    }

    const tile = await this.svc.fetchTile(upstream);
    if (!tile) {
      reply.code(502).send('upstream error');
      return;
    }

    reply
      .header('cache-control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400')
      .header('x-tile-source', parsed.host)
      .type(tile.contentType)
      .code(200)
      .send(tile.body);
  }
}
