import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

import { AuthService } from './auth.service.js';

class CredentialsDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly svc: AuthService) {}

  @Post('signup') signup(@Body() dto: CredentialsDto) { return this.svc.signup(dto.email, dto.password); }
  @Post('login')  login(@Body()  dto: CredentialsDto) { return this.svc.login(dto.email,  dto.password); }
}
