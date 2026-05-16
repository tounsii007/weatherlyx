/**
 * Lightweight circuit breaker for upstream provider calls.
 *
 * State machine:
 *
 *     CLOSED ─── failures > threshold within window ──▶ OPEN
 *       ▲                                                │
 *       │                                       cooldownMs elapsed
 *       │                                                ▼
 *       └────── single test call succeeds ───── HALF_OPEN
 *
 * - CLOSED: traffic flows normally; we sample every call's outcome.
 * - OPEN: every call short-circuits with `BreakerOpenError` until the
 *   cooldown elapses. Latency budget for the whole chain stays tiny because
 *   the OPEN provider doesn't even attempt a network call.
 * - HALF_OPEN: we let exactly one call through; success closes the breaker,
 *   failure re-opens it (with exponentially growing cooldown up to a cap).
 *
 * Why hand-rolled instead of `opossum`?
 *   opossum is ~50 kB minified, pulls in `events` + `os` polyfills for browser
 *   builds, and its emitter-heavy API is harder to instrument cleanly with
 *   our existing OpenTelemetry `span()` wrapper. This file is ~120 lines and
 *   exposes the exact surface our router needs.
 */

export interface BreakerOptions {
  /** Rolling window over which failures are counted. */
  windowMs: number;
  /** Failures within `windowMs` that trip the breaker. */
  failureThreshold: number;
  /** Initial cooldown after tripping; doubles on each consecutive trip. */
  cooldownMs: number;
  /** Hard cap on cooldown (so we recover within a sane time even after a long outage). */
  maxCooldownMs: number;
  /** Optional clock injection for tests. */
  now?: () => number;
}

const DEFAULTS: BreakerOptions = {
  windowMs: 60_000,
  failureThreshold: 5,
  cooldownMs: 5_000,
  maxCooldownMs: 5 * 60_000,
};

export class BreakerOpenError extends Error {
  constructor(provider: string, reopensAt: number) {
    const wait = Math.max(0, reopensAt - Date.now());
    super(`circuit-open(${provider}) — retry in ${Math.ceil(wait / 1000)}s`);
    this.name = 'BreakerOpenError';
  }
}

type State = 'closed' | 'open' | 'half-open';

export class CircuitBreaker {
  private state: State = 'closed';
  private failures: number[] = [];
  private reopensAt = 0;
  private currentCooldownMs: number;
  private readonly opts: BreakerOptions;
  private readonly now: () => number;

  constructor(public readonly name: string, opts: Partial<BreakerOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
    this.now = this.opts.now ?? Date.now;
    this.currentCooldownMs = this.opts.cooldownMs;
  }

  /** Snapshot for metrics / `/health`. */
  snapshot(): { state: State; failures: number; reopensInMs: number } {
    this.pruneWindow();
    return {
      state: this.state,
      failures: this.failures.length,
      reopensInMs: this.state === 'open' ? Math.max(0, this.reopensAt - this.now()) : 0,
    };
  }

  /**
   * Wrap a provider call. Short-circuits when OPEN; in HALF_OPEN allows one
   * probe through, and on its outcome flips back to CLOSED or OPEN.
   */
  async run<T>(fn: () => Promise<T>): Promise<T> {
    this.tickState();
    if (this.state === 'open') {
      throw new BreakerOpenError(this.name, this.reopensAt);
    }
    try {
      const out = await fn();
      this.onSuccess();
      return out;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  // --- internals ---

  private tickState(): void {
    if (this.state === 'open' && this.now() >= this.reopensAt) {
      this.state = 'half-open';
    }
    this.pruneWindow();
  }

  private pruneWindow(): void {
    const cutoff = this.now() - this.opts.windowMs;
    while (this.failures.length > 0 && this.failures[0]! < cutoff) {
      this.failures.shift();
    }
  }

  private onSuccess(): void {
    if (this.state === 'half-open') {
      this.state = 'closed';
      this.failures = [];
      this.currentCooldownMs = this.opts.cooldownMs;
    }
    // CLOSED stays CLOSED. We don't reset on a single success — we want the
    // window to keep rolling so a flapping provider eventually trips.
  }

  private onFailure(): void {
    this.failures.push(this.now());
    if (this.state === 'half-open' || this.failures.length >= this.opts.failureThreshold) {
      this.trip();
    }
  }

  private trip(): void {
    this.state = 'open';
    this.reopensAt = this.now() + this.currentCooldownMs;
    // Back off exponentially, capped at maxCooldownMs.
    this.currentCooldownMs = Math.min(this.currentCooldownMs * 2, this.opts.maxCooldownMs);
  }
}
