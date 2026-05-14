import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { scrypt as scryptCb, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import { PgService } from '../db/pg.service.js';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

@Injectable()
export class AuthService {
  constructor(private readonly db: PgService, private readonly jwt: JwtService) {}

  async signup(email: string, password: string) {
    const sql = this.db.query();
    const salt = randomBytes(16);
    const hash = await scrypt(password, salt, 64);
    const stored = `${salt.toString('hex')}:${hash.toString('hex')}`;
    const rows = await sql`
      INSERT INTO users (email, password_hash, locale, units, tier)
      VALUES (${email.toLowerCase()}, ${stored}, 'en', 'metric', 'free')
      RETURNING id
    `;
    const id = rows[0]?.['id'] as string;
    return this.tokens(id);
  }

  async login(email: string, password: string) {
    const sql = this.db.query();
    const rows = await sql`
      SELECT id, password_hash FROM users WHERE email = ${email.toLowerCase()} LIMIT 1
    `;
    const row = rows[0];
    if (!row) throw new UnauthorizedException();
    const [saltHex, hashHex] = String(row['password_hash']).split(':');
    const salt = Buffer.from(saltHex!, 'hex');
    const expected = Buffer.from(hashHex!, 'hex');
    const got = await scrypt(password, salt, 64);
    if (got.length !== expected.length || !timingSafeEqual(got, expected)) {
      throw new UnauthorizedException();
    }
    return this.tokens(row['id'] as string);
  }

  private async tokens(userId: string) {
    const access = await this.jwt.signAsync({ sub: userId, typ: 'access' });
    const refreshSecret = process.env['JWT_REFRESH_SECRET'] ?? '';
    const refresh = await this.jwt.signAsync(
      { sub: userId, typ: 'refresh' },
      { secret: refreshSecret, expiresIn: process.env['JWT_REFRESH_TTL'] ?? '30d' },
    );
    return { access, refresh };
  }
}
