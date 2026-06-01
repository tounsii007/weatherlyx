import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

import { Public } from '../auth/auth.decorators.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

import { MeService, PUSH_SUB_TYPES } from './me.service.js';

class PushSubscribeDto {
  @IsIn(['web', 'ios', 'android']) platform!: 'web' | 'ios' | 'android';
  @IsString() token!: string;
  @IsInt() @Min(1) placeId!: number;
  /**
   * Notification categories this subscription opts into. A mix of alert
   * severities ('minor'|'moderate'|'severe'|'extreme') and the
   * notification-sender types ('daily' morning summary, 'rain' rain-start).
   * Optional — omit to keep the server default ('severe','extreme').
   * `each: true` validates every array element against the allowed set so a
   * typo is rejected, but every previously-valid value still passes.
   */
  @IsOptional() @IsArray() @IsIn(PUSH_SUB_TYPES, { each: true }) types?: string[];
  /**
   * Optional local quiet-hours window (0–23). `quietFrom` is inclusive,
   * `quietTo` exclusive; `from > to` wraps past midnight (22→7 = 10pm–7am).
   * Send both or neither — the service rejects a half-set window. Senders skip
   * any delivery whose local hour falls inside the window.
   */
  @IsOptional() @IsInt() @Min(0) @Max(23) quietFrom?: number;
  @IsOptional() @IsInt() @Min(0) @Max(23) quietTo?: number;
}

class FavoriteDto {
  @IsInt() @Min(1) placeId!: number;
}

/** Minimal request shape — JwtAuthGuard populates `user` upstream. */
interface AuthedRequest { user?: { sub: string; tier?: string } }

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
@UseGuards(JwtAuthGuard)
export class MeController {
  constructor(private readonly svc: MeService) {}

  @Get()
  @ApiOperation({ summary: 'Profile + tier for the currently authenticated user' })
  async me(@Req() req: AuthedRequest) {
    return this.svc.profile(req.user!.sub);
  }

  /**
   * Anonymous endpoint — the VAPID public key is, by definition, public; the
   * service worker needs it to call PushManager.subscribe(). The matching
   * private key never leaves the server. We don't gate behind auth so
   * unauthenticated visitors can still see the opt-in flow.
   */
  @Get('push/vapid-public-key')
  @Public()
  @ApiOperation({ summary: 'Server VAPID public key for the Push API' })
  vapidKey() {
    return { publicKey: process.env['VAPID_PUBLIC_KEY'] ?? '' };
  }

  @Get('export')
  @ApiOperation({ summary: 'Export every row the caller owns as JSON (GDPR Art. 20).' })
  async exportAccount(@Req() req: AuthedRequest) {
    return this.svc.exportAccount(req.user!.sub);
  }

  @Post('push/subscribe')
  @ApiOperation({ summary: 'Register a push subscription (web/iOS/Android)' })
  async subscribe(@Req() req: AuthedRequest, @Body() dto: PushSubscribeDto) {
    return this.svc.subscribePush({
      userId: req.user!.sub,
      platform: dto.platform,
      token: dto.token,
      placeId: dto.placeId,
      // exactOptionalPropertyTypes: only spread optional fields when defined.
      ...(dto.types !== undefined ? { types: dto.types } : {}),
      ...(dto.quietFrom !== undefined ? { quietFrom: dto.quietFrom } : {}),
      ...(dto.quietTo !== undefined ? { quietTo: dto.quietTo } : {}),
    });
  }

  @Delete('push/subscribe/:id')
  @ApiOperation({ summary: 'Remove a push subscription' })
  async unsubscribe(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.svc.unsubscribePush(req.user!.sub, id);
  }

  @Delete()
  @ApiOperation({ summary: 'Delete the calling account (GDPR Art. 17). Permanent and irreversible.' })
  async deleteAccount(@Req() req: AuthedRequest) {
    return this.svc.deleteAccount(req.user!.sub, (req as { ip?: string }).ip);
  }

  @Get('favorites')
  async favorites(@Req() req: AuthedRequest) {
    return this.svc.listFavorites(req.user!.sub);
  }

  @Post('favorites')
  async addFavorite(@Req() req: AuthedRequest, @Body() dto: FavoriteDto) {
    return this.svc.addFavorite(req.user!.sub, dto.placeId);
  }

  @Delete('favorites/:placeId')
  async removeFavorite(@Req() req: AuthedRequest, @Param('placeId') placeId: string) {
    return this.svc.removeFavorite(req.user!.sub, Number(placeId));
  }
}
