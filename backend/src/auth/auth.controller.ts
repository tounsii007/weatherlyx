import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

import { Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

interface AuthedRequest { user?: { sub: string; tier?: string }; ip?: string }

class CredentialsDto {
  @IsEmail() email!: string;
  // The 8-char floor here is just shape validation — the real 12-char
  // minimum is enforced inside AuthService.validatePassword(), so the same
  // policy applies regardless of how callers reach the service.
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
  signup(@Body() dto: CredentialsDto, @Req() req: AuthedRequest) {
    return this.svc.signup(dto.email, dto.password, req.ip);
  }

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Exchange credentials for a token pair' })
  login(@Body() dto: CredentialsDto, @Req() req: AuthedRequest) {
    return this.svc.login(dto.email, dto.password, req.ip);
  }

  @Post('refresh')
  @Public()
  @ApiOperation({ summary: 'Rotate the refresh token for a fresh access + refresh pair' })
  refresh(@Body() dto: RefreshDto) { return this.svc.refresh(dto.refreshToken); }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke every active refresh token for the authenticated user' })
  async logout(@Req() req: AuthedRequest) {
    if (!req.user?.sub) return { ok: true };
    await this.svc.revokeAll(req.user.sub);
    return { ok: true };
  }
}
