import { Injectable, BadRequestException } from '@nestjs/common';

import { PgService } from '../db/pg.service.js';

export interface PushSubscribeInput {
  userId: string;
  platform: 'web' | 'ios' | 'android';
  token: string;
  placeId: number;
  types?: string[];
}

@Injectable()
export class MeService {
  constructor(private readonly db: PgService) {}

  async profile(userId: string) {
    const sql = this.db.query();
    const rows = await sql`
      SELECT id, email, locale, units, tier, premium_since, created_at
        FROM users
       WHERE id = ${userId}
       LIMIT 1
    `;
    return rows[0] ?? null;
  }

  async subscribePush(input: PushSubscribeInput) {
    if (!input.token) throw new BadRequestException('token required');
    if (!['web', 'ios', 'android'].includes(input.platform)) {
      throw new BadRequestException('bad platform');
    }
    const types = input.types?.length ? input.types : ['severe', 'extreme'];
    const sql = this.db.query();
    const rows = await sql`
      INSERT INTO push_subs (user_id, platform, token, place_id, types)
      VALUES (${input.userId}, ${input.platform}, ${input.token}, ${input.placeId}, ${types})
      RETURNING id
    `;
    return { id: rows[0]?.['id'] as string };
  }

  async unsubscribePush(userId: string, subId: string) {
    const sql = this.db.query();
    const rows = await sql`
      DELETE FROM push_subs
       WHERE id::text = ${subId}
         AND user_id = ${userId}
       RETURNING id
    `;
    return { removed: rows.length };
  }

  async listFavorites(userId: string) {
    const sql = this.db.query();
    return sql`
      SELECT p.id, p.name, p.country_code, p.admin1, f.sort
        FROM favorites f
        JOIN places p ON p.id = f.place_id
       WHERE f.user_id = ${userId}
       ORDER BY f.sort ASC, f.created_at ASC
    `;
  }

  async addFavorite(userId: string, placeId: number) {
    const sql = this.db.query();
    await sql`
      INSERT INTO favorites (user_id, place_id)
      VALUES (${userId}, ${placeId})
      ON CONFLICT DO NOTHING
    `;
    return { ok: true };
  }

  async removeFavorite(userId: string, placeId: number) {
    const sql = this.db.query();
    await sql`
      DELETE FROM favorites WHERE user_id = ${userId} AND place_id = ${placeId}
    `;
    return { ok: true };
  }
}
