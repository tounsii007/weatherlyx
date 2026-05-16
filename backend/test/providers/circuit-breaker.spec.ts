import { describe, expect, it } from 'vitest';

import { BreakerOpenError, CircuitBreaker } from '../../src/providers/circuit-breaker.js';

describe('CircuitBreaker', () => {
  function fakeClock(start = 1_000_000): { now: () => number; advance: (ms: number) => void } {
    let t = start;
    return { now: () => t, advance: (ms) => { t += ms; } };
  }

  it('stays closed under threshold and lets calls through', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker('p', { now: clock.now, failureThreshold: 3, windowMs: 10_000, cooldownMs: 1_000, maxCooldownMs: 60_000 });
    await expect(cb.run(async () => 'ok')).resolves.toBe('ok');
    expect(cb.snapshot().state).toBe('closed');
  });

  it('opens after failureThreshold failures within the rolling window', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker('p', { now: clock.now, failureThreshold: 3, windowMs: 10_000, cooldownMs: 1_000, maxCooldownMs: 60_000 });
    for (let i = 0; i < 3; i++) {
      await expect(cb.run(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    }
    expect(cb.snapshot().state).toBe('open');
    // While open, run() refuses to even invoke the supplied function.
    let called = false;
    await expect(cb.run(async () => { called = true; return 'unreachable'; })).rejects.toBeInstanceOf(BreakerOpenError);
    expect(called).toBe(false);
  });

  it('transitions open → half-open after cooldown, then closes on success', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker('p', { now: clock.now, failureThreshold: 2, windowMs: 10_000, cooldownMs: 1_000, maxCooldownMs: 60_000 });
    for (let i = 0; i < 2; i++) await expect(cb.run(async () => { throw new Error('x'); })).rejects.toThrow();
    expect(cb.snapshot().state).toBe('open');
    clock.advance(1_200);
    // half-open probe allowed
    await expect(cb.run(async () => 'ok')).resolves.toBe('ok');
    expect(cb.snapshot().state).toBe('closed');
  });

  it('half-open failure re-opens with exponential cooldown', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker('p', { now: clock.now, failureThreshold: 2, windowMs: 10_000, cooldownMs: 1_000, maxCooldownMs: 60_000 });
    for (let i = 0; i < 2; i++) await expect(cb.run(async () => { throw new Error('x'); })).rejects.toThrow();
    clock.advance(1_200);
    await expect(cb.run(async () => { throw new Error('still failing'); })).rejects.toThrow();
    const snap = cb.snapshot();
    expect(snap.state).toBe('open');
    // Second cooldown is doubled, so it should be > the initial 1000ms.
    expect(snap.reopensInMs).toBeGreaterThan(1500);
  });

  it('prunes old failures outside the rolling window', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker('p', { now: clock.now, failureThreshold: 3, windowMs: 1_000, cooldownMs: 5_000, maxCooldownMs: 60_000 });
    await expect(cb.run(async () => { throw new Error('x'); })).rejects.toThrow();
    await expect(cb.run(async () => { throw new Error('x'); })).rejects.toThrow();
    clock.advance(2_000); // first two failures fall outside the 1s window
    await expect(cb.run(async () => { throw new Error('x'); })).rejects.toThrow();
    expect(cb.snapshot().state).toBe('closed');
  });
});
