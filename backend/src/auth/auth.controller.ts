import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { Public } from './auth.decorators.js';

class CredentialsDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
}

class RefreshDto {
  @IsString() refreshToken!: string;
}

@ApiTags('auth')
@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(private readonly svc: AuthService) {}

  @Post('signup')
  @Public()
  @ApiOperation({ summary: 'Create an account; returns an access + refresh pair' })
  signup(@Body() dto: CredentialsDto) { return this.svc.signup(dto.email, dto.password); }

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Exchange credentials for a token pair' })
  login(@Body() dto: CredentialsDto) { return this.svc.login(dto.email, dto.password); }

  @Post('refresh')
  @Public()
  @ApiOperation({ summary: 'Rotate the refresh token for a fresh access + refresh pair' })
  refresh(@Body() dto: RefreshDto) { return this.svc.refresh(dto.refreshToken); }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke every active refresh token for the authenticated user' })
  async logout(@Req() req: FastifyRequest & { user?: { sub: string } }) {
    if (!req.user?.sub) return { ok: true };
    await this.svc.revokeAll(req.user.sub);
    return { ok: true };
  }
}
