import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import postgres, { type Sql } from 'postgres';

@Injectable()
export class PgService implements OnModuleInit, OnModuleDestroy {
  private sql!: Sql;

  onModuleInit() {
    const url = process.env['DATABASE_URL'];
    if (!url) throw new Error('DATABASE_URL not set');
    this.sql = postgres(url, {
      max: 10,
      idle_timeout: 30,
      connect_timeout: 10,
      transform: { undefined: null },
    });
  }

  async onModuleDestroy() {
    await this.sql?.end({ timeout: 5 });
  }

  /** Tagged-template SQL. Always parametrized — never string-concat user input. */
  query(): Sql {
    return this.sql;
  }
}
