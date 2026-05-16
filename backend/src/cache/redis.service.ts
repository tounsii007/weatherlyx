import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

import { span } from '../common/tracing/otel.js';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(RedisService.name);
  private client!: Redis;

  onModuleInit() {
    const url = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
    this.client = new Redis(url, {
      lazyConnect: false,
      maxRetriesPerRequest: 3,
      enableAutoPipelining: true,
    });
    this.client.on('error', (e) => this.log.warn(`redis error: ${e.message}`));
  }

  async onModuleDestroy() {
    await this.client?.quit();
  }

  raw(): Redis {
    return this.client;
  }

  /**
   * Span attributes follow the OTel semantic conventions for `db.system=redis`
   * so Tempo/Honeycomb's Redis dashboards light up automatically. We tag the
   * key only at low cardinality (the first colon-separated prefix) to avoid
   * blowing up cardinality on user-id-shaped keys.
   */
  private keyPrefix(key: string): string {
    const i = key.indexOf(':');
    return i > 0 ? key.slice(0, i) : key;
  }

  async get<T>(key: string): Promise<T | null> {
    return span('redis.get', { 'db.system': 'redis', 'db.operation': 'GET', 'db.key.prefix': this.keyPrefix(key) }, async () => {
      const v = await this.client.get(key);
      return v ? (JSON.parse(v) as T) : null;
    });
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    return span('redis.set', { 'db.system': 'redis', 'db.operation': 'SET', 'db.key.prefix': this.keyPrefix(key), 'db.ttl_seconds': ttlSeconds }, async () => {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    });
  }

  async del(key: string): Promise<void> {
    return span('redis.del', { 'db.system': 'redis', 'db.operation': 'DEL', 'db.key.prefix': this.keyPrefix(key) }, async () => {
      await this.client.del(key);
    });
  }

  /** Increment-by-1, returning the new value. Used for rate-limit token buckets. */
  async incrTtl(key: string, ttlSeconds: number): Promise<number> {
    return span('redis.incr_ttl', { 'db.system': 'redis', 'db.operation': 'INCR+EXPIRE', 'db.key.prefix': this.keyPrefix(key), 'db.ttl_seconds': ttlSeconds }, async () => {
      const pipe = this.client.multi().incr(key).expire(key, ttlSeconds);
      const res = await pipe.exec();
      return Number(res?.[0]?.[1] ?? 0);
    });
  }
}
