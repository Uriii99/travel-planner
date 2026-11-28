import { describe, expect, it } from 'vitest';
import { constantTimeEqual, hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from './password';

// Low iteration count keeps tests fast; the hash format carries the count so this is fine.
const ITER = 1_000;
const good = 'mat-khau-that-la-dai-123';

describe('hashPassword', () => {
  it('hashes in the parseable pbkdf2-sha256 format with a random salt', async () => {
    const h = await hashPassword(good, ITER);
    const [scheme, iter, salt, hash] = h.split('$');
    expect(scheme).toBe('pbkdf2-sha256-c100k');
    expect(Number(iter)).toBe(ITER);
    expect(salt).toHaveLength(24); // 16 bytes base64
    expect(hash!.length).toBeGreaterThan(40);
    const again = await hashPassword(good, ITER);
    expect(again).not.toBe(h); // fresh salt every time
  });

  it('rejects empty and short passwords', async () => {
    await expect(hashPassword('')).rejects.toThrow();
    await expect(hashPassword('a'.repeat(MIN_PASSWORD_LENGTH - 1))).rejects.toThrow();
    await expect(hashPassword('a'.repeat(MIN_PASSWORD_LENGTH), ITER)).resolves.toBeTruthy();
  });
});

describe('verifyPassword', () => {
  it('accepts the right password', async () => {
    const h = await hashPassword(good, ITER);
    expect(await verifyPassword(good, h)).toBe(true);
  });

  it('rejects a wrong password', async () => {
    const h = await hashPassword(good, ITER);
    expect(await verifyPassword(good + 'x', h)).toBe(false);
    expect(await verifyPassword('', h)).toBe(false);
  });

  it('rejects malformed hashes without throwing', async () => {
    for (const bad of [
      '',
      'garbage',
      'pbkdf2-sha256$notanumber$aaaa$bbbb',
      'pbkdf2-sha256$1000$short$bbbb',
      'scrypt$1000$aaaaaaaaaaaaaaaaaaaaaa$bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      'pbkdf2-sha256$1000$!!!invalid!!!$bbbb',
      'pbkdf2-sha256$99999999$aaaaaaaaaaaaaaaaaaaaaa$bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    ]) {
      expect(await verifyPassword(good, bad)).toBe(false);
    }
  });
});

describe('constantTimeEqual', () => {
  it('compares byte arrays by value', () => {
    const a = new Uint8Array([1, 2, 3]);
    expect(constantTimeEqual(a, new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(a, new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeEqual(a, new Uint8Array([1, 2]))).toBe(false);
    expect(constantTimeEqual(a, new Uint8Array(0))).toBe(false);
  });
});
