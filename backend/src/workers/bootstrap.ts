/**
 * Worker bootstrap helpers — minimal NestJS context so a worker can DI services
 * (router, alerts ingest, push) without booting the HTTP server.
 */
import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';

import { AppModule } from '../app.module.js';

export async function bootstrapContext(): Promise<INestApplicationContext> {
  return NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
}

export const REDIS_CONN = () => ({
  host: hostFrom(process.env.REDIS_URL ?? 'redis://localhost:6379').host,
  port: hostFrom(process.env.REDIS_URL ?? 'redis://localhost:6379').port,
});

function hostFrom(url: string): { host: string; port: number } {
  try {
    const u = new URL(url);
    return { host: u.hostname, port: Number(u.port || 6379) };
  } catch {
    return { host: 'localhost', port: 6379 };
  }
}
