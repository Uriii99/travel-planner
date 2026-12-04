import { describe, expect, it } from 'vitest';
import { createSessionToken, SESSION_TTL_MS, verifySessionToken } from './session';

const SECRET = 'test-secret-at-least-32-bytes-long!!';
const OTHER = 'another-secret-at-least-32-bytes!!!';
const USER = { sid: 'session-1', userId: 'user-1', username: 'alice', tv: 0 };

describe('session tokens', () => {
  it('verifies a freshly created token and returns the session user', async () => {
    const token = await createSessionToken(SECRET, USER);
    expect(await verifySessionToken(token, SECRET)).toMatchObject(USER);
  });

  it('rejects a tampered token', async () => {
    const token = await createSessionToken(SECRET, USER);
    const [payload, sig] = token.split('.');
    // Flip one character of the signature.
    const flipped = sig!.slice(0, -1) + (sig!.endsWith('A') ? 'B' : 'A');
    expect(await verifySessionToken(`${payload}.${flipped}`, SECRET)).toBeNull();
    // Tamper with the payload instead.
    const evil = btoa(
      JSON.stringify({ userId: 'admin', username: 'admin', exp: Date.now() + 1e6 }),
    );
    expect(await verifySessionToken(`${evil}.${sig}`, SECRET)).toBeNull();
  });

  it('rejects a token signed with another secret', async () => {
    const token = await createSessionToken(OTHER, USER);
    expect(await verifySessionToken(token, SECRET)).toBeNull();
  });

  it('rejects an expired token', async () => {
    const past = Date.now() - SESSION_TTL_MS - 60_000;
    const token = await createSessionToken(SECRET, USER, past);
    expect(await verifySessionToken(token, SECRET)).toBeNull();
  });

  it('rejects missing, malformed and odd-payload tokens', async () => {
    for (const bad of [undefined, '', 'no-dot-here', '.sig', 'abc.sig']) {
      expect(await verifySessionToken(bad, SECRET)).toBeNull();
    }
    // Valid signature over a payload missing the user fields is still useless.
    const bare = btoa(JSON.stringify({ hello: 'world' }));
    const sig = await createSessionToken(SECRET, USER);
    // borrow a real signature shape — but signed over the wrong payload, so also null.
    expect(await verifySessionToken(`${bare}.${sig.split('.')[1]}`, SECRET)).toBeNull();
  });

  it('honors the exp inside the payload, not just the signature', async () => {
    const future = Date.now() + 1000;
    const token = await createSessionToken(SECRET, USER, future - SESSION_TTL_MS);
    expect(await verifySessionToken(token, SECRET, future + 2000)).toBeNull();
  });
});
