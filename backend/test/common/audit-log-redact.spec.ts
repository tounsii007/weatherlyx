import { describe, expect, it } from 'vitest';

import { maskEmail, redactMeta } from '../../src/common/audit/audit-log.service.js';

describe('maskEmail', () => {
  it('keeps first + last local char and the full domain', () => {
    expect(maskEmail('john.smith@example.com')).toBe('j…h@example.com');
  });

  it('handles very short locals', () => {
    expect(maskEmail('a@x.io')).toBe('*@x.io');
    expect(maskEmail('ab@x.io')).toBe('*@x.io');
  });

  it('falls back when the input has no @', () => {
    expect(maskEmail('not-an-email')).toBe('[masked]');
  });
});

describe('redactMeta', () => {
  it('drops password / token / authorization fields entirely', () => {
    const out = redactMeta({
      password: 'p4ssw0rd!',
      Password_Hash: 'deadbeef',
      Refresh_Token: 'rt_xxx',
      Authorization: 'Bearer foo',
      cookie: 'session=abc',
      apiKey: 'sk_live_xxx',
      keep: 'me',
    });
    expect(out).toEqual({ keep: 'me' });
  });

  it('masks email values', () => {
    const out = redactMeta({ email: 'john.smith@example.com' });
    expect(out).toEqual({ email: 'j…h@example.com' });
  });

  it('caps long string values at 256 chars + ellipsis', () => {
    const long = 'x'.repeat(500);
    const out = redactMeta({ note: long });
    expect((out['note'] as string).length).toBe(257);
    expect(out['note']).toMatch(/^x{256}…$/);
  });

  it('passes through non-string values unchanged', () => {
    const out = redactMeta({ count: 42, flag: true, nested: { a: 1 } });
    expect(out).toEqual({ count: 42, flag: true, nested: { a: 1 } });
  });
});
