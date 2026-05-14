import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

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

  async get<T>(key: string): Promise<T | null> {
    const v = await this.client.get(key);
    return v ? (JSON.parse(v) as T) : null;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  }

  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  /** Increment-by-1, returning the new value. Used for rate-limit token buckets. */
  async incrTtl(key: string, ttlSeconds: number): Promise<number> {
    const pipe = this.client.multi().incr(key).expire(key, ttlSeconds);
    const res = await pipe.exec();
    return Number(res?.[0]?.[1] ?? 0);
  }
}
