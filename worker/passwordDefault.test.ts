import { describe, expect, it, vi } from 'vitest';
// Deliberately NOT importing ./testutil: this file's module graph is its own, so the
// test-only work-factor setter is never called here (review phase-9).
import { hashPassword, setPasswordIterationsForTests, verifyPassword } from './auth/password';

describe('password hashing in production (no test setter)', () => {
  it('hashPassword stores 600 000 rounds when nothing lowered it', async () => {
    const stored = await hashPassword('mot-mat-khau-du-dai');
    expect(stored.split('$')[1]).toBe('600000');
    expect(await verifyPassword('mot-mat-khau-du-dai', stored)).toBe(true);
  }, 30_000); // one real 600k hash on purpose: this is the guard the review asked for

  it('the test-only setter refuses to run outside Vitest (review phase-9)', () => {
    vi.stubEnv('VITEST', '');
    try {
      expect(() => setPasswordIterationsForTests(1_000)).toThrow(/tests only/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
