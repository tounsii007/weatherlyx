import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Injectable, Logger } from '@nestjs/common';
import postgres, { type Sql } from 'postgres';

@Injectable()
export class PgService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(PgService.name);
  private sql!: Sql;

  onModuleInit() {
    const url = process.env['DATABASE_URL'];
    if (!url) throw new Error('DATABASE_URL not set');

    // Pool sized for ~3 backend pods × default Postgres max_connections=100,
    // leaving headroom for migrations + workers. Override via DB_POOL_MAX.
    const max = Number(process.env['DB_POOL_MAX'] ?? 10);
    const statementTimeoutMs = Number(process.env['DB_STATEMENT_TIMEOUT_MS'] ?? 8_000);
    const idleInTxnTimeoutMs = Number(process.env['DB_IDLE_IN_TXN_TIMEOUT_MS'] ?? 15_000);
    const lockTimeoutMs = Number(process.env['DB_LOCK_TIMEOUT_MS'] ?? 4_000);

    // exactOptionalPropertyTypes: build the options object incrementally
    // so the conditional `debug` field is never present-but-undefined.
    const opts: Parameters<typeof postgres>[1] = {
      max,
      idle_timeout: 30,
      connect_timeout: 10,
      transform: { undefined: null },
      // postgres-js runs these SET LOCAL-style commands on every new
      // backend connection so we never have to remember to set them per
      // session. statement_timeout is the most important one: a runaway
      // query that exceeds 8 s is killed by Postgres rather than tying
      // up a pool slot indefinitely.
      // postgres-js's connection-parameter typings expect numbers for the
      // GUCs that accept duration values, but the wire protocol receives
      // them as strings (Postgres parses '8000' the same as 8000). Cast
      // through unknown so the driver gets the values it ships out, while
      // letting our env-driven config stay numeric at the call site.
      connection: {
        application_name: process.env['NODE_ENV'] === 'production' ? 'weatherlyx-api' : 'weatherlyx-api-dev',
        statement_timeout: statementTimeoutMs as unknown as number,
        idle_in_transaction_session_timeout: idleInTxnTimeoutMs as unknown as number,
        lock_timeout: lockTimeoutMs as unknown as number,
      },
      onnotice: () => {/* NOTICE is just chatter — silence */},
    };
    if (process.env['DB_DEBUG'] === '1') {
      opts.debug = (_conn, query) =>
        this.log.debug(`sql: ${query.replace(/\s+/g, ' ').slice(0, 200)}`);
    }
    this.sql = postgres(url, opts);
    this.log.log(`pg pool ready max=${max} stmt-timeout=${statementTimeoutMs}ms`);
  }

  async onModuleDestroy() {
    // Generous grace so in-flight queries can finish; force-close after.
    // Pair with the shutdown timeout in main.ts so the process doesn't
    // wait on a stuck query forever.
    await this.sql?.end({ timeout: Number(process.env['DB_SHUTDOWN_TIMEOUT_S'] ?? 5) });
  }

  /** Tagged-template SQL. Always parametrized — never string-concat user input. */
  query(): Sql {
    return this.sql;
  }
}
