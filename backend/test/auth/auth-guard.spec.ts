import { describe, expect, it, vi } from 'vitest';

import { AuthGuardService } from '../../src/auth/auth-guard.service.js';

/**
 * A tag-template `sql` stub that lets each test choreograph its own
 * replies. The matcher is the joined raw SQL with `?` for placeholders;
 * we look at the leading verb to decide what shape to return.
 */
function fakeDb(programmable: Array<{ match: RegExp; reply: unknown[] | ((vals: unknown[]) => unknown[]) }>) {
  return {
    query: () => (strings: TemplateStringsArray, ...vals: unknown[]) => {
      const sql = strings.join('?');
      for (const p of programmable) {
        if (p.match.test(sql)) {
          const out = typeof p.reply === 'function' ? p.reply(vals) : p.reply;
          return Promise.resolve(out);
        }
      }
      return Promise.resolve([]);
    },
  } as never;
}

describe('AuthGuardService', () => {
  it('reports not-locked when no rows exist', async () => {
    const guard = new AuthGuardService(fakeDb([]));
    expect(await guard.isLocked('a@b.c', '1.1.1.1')).toBe(false);
  });

  it('reports locked when locked_until is in the future on the email axis', async () => {
    const future = new Date(Date.now() + 60_000);
    const guard = new AuthGuardService(fakeDb([
      { match: /SELECT axis, locked_until/i, reply: [{ axis: 'email', locked_until: future }] },
    ]));
    expect(await guard.isLocked('a@b.c', '1.1.1.1')).toBe(true);
  });

  it('reports not-locked when locked_until is in the past', async () => {
    const past = new Date(Date.now() - 60_000);
    const guard = new AuthGuardService(fakeDb([
      { match: /SELECT axis, locked_until/i, reply: [{ axis: 'email', locked_until: past }] },
    ]));
    expect(await guard.isLocked('a@b.c', '1.1.1.1')).toBe(false);
  });

  it('records two failures (email + ip axes) per call', async () => {
    const writes: string[] = [];
    const guard = new AuthGuardService({
      query: () => (strings: TemplateStringsArray) => {
        const sql = strings.join('?');
        if (/INSERT INTO auth_failed_attempts/i.test(sql)) writes.push('insert');
        if (/UPDATE auth_failed_attempts/i.test(sql)) writes.push('lock');
        return Promise.resolve([{ attempts: 1 }]);
      },
    } as never);
    await guard.recordFailure('a@b.c', '1.1.1.1');
    // One INSERT per axis (email + ip). attempts=1 means no lock yet.
    expect(writes.filter((w) => w === 'insert')).toHaveLength(2);
    expect(writes.filter((w) => w === 'lock')).toHaveLength(0);
  });

  it('locks both axes when the threshold is crossed', async () => {
    const writes: string[] = [];
    // Force the INSERT path to report 100 attempts so we trip the threshold.
    const guard = new AuthGuardService({
      query: () => (strings: TemplateStringsArray) => {
        const sql = strings.join('?');
        if (/INSERT INTO auth_failed_attempts/i.test(sql)) {
          writes.push('insert');
          return Promise.resolve([{ attempts: 100 }]);
        }
        if (/UPDATE auth_failed_attempts/i.test(sql)) {
          writes.push('lock');
          return Promise.resolve([]);
        }
        return Promise.resolve([]);
      },
    } as never);
    const tripped = await guard.recordFailure('a@b.c', '1.1.1.1');
    expect(tripped).toBe(true);
    expect(writes.filter((w) => w === 'lock')).toHaveLength(2);
  });

  it('clear() deletes rows on both axes', async () => {
    let deleted = false;
    const guard = new AuthGuardService({
      query: () => (strings: TemplateStringsArray) => {
        const sql = strings.join('?');
        if (/DELETE FROM auth_failed_attempts/i.test(sql)) deleted = true;
        return Promise.resolve([]);
      },
    } as never);
    await guard.clear('a@b.c', '1.1.1.1');
    expect(deleted).toBe(true);
  });

  it('fails open when the table does not exist', async () => {
    const guard = new AuthGuardService({
      query: () => () => Promise.reject(new Error('relation does not exist')),
    } as never);
    const spy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    await expect(guard.isLocked('a@b.c', '1.1.1.1')).resolves.toBe(false);
    await expect(guard.recordFailure('a@b.c', '1.1.1.1')).resolves.toBe(false);
    await expect(guard.clear('a@b.c', '1.1.1.1')).resolves.toBeUndefined();
    spy.mockRestore();
  });
});
