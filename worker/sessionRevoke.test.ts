import { describe, expect, it } from 'vitest';
import app from './index';
import { createSessionToken, SESSION_MAX_MS, SESSION_TTL_MS } from './auth/session';
import { testEnv } from './testutil';
import { DATA_VERSION } from '../src/types/dataVersion';

/**
 * Issue #44: logout revokes the session SERVER-side (D1 `sessions` row), so a copied
 * cookie stops working; other devices keep theirs; sessions have an absolute cap that
 * sliding renewal cannot pass; tokens without a session id (pre-#44) are refused.
 */
const SECRET = 'test-session-secret-32-bytes-long!';
const INVITE = 'test-invite-code';
const PASSWORD = 'mat-khau-that-la-dai-123';
const origin = { origin: 'https://example.com' };
const host = { host: 'example.com', 'x-data-version': String(DATA_VERSION) };
const DAY = 24 * 60 * 60 * 1000;

const env = () => testEnv({ INVITE_CODE: INVITE, SESSION_SECRET: SECRET });
type TestEnv = ReturnType<typeof env>;

const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!;
const payloadOf = (cookie: string) =>
  JSON.parse(atob(cookie.split('=')[1]!.split('.')[0]!)) as Record<string, unknown>;

const post = (e: TestEnv, path: string, body: object, cookie?: string) =>
  app.request(
    path,
    {
      method: 'POST',
      headers: { ...origin, ...host, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    },
    e,
  );
const me = (e: TestEnv, cookie: string) =>
  app.request('/api/auth/me', { headers: { cookie, ...host } }, e);
const trips = (e: TestEnv, cookie: string) =>
  app.request('/api/trips', { headers: { cookie, ...host } }, e);

async function signUp(e: TestEnv) {
  const res = await post(e, '/api/auth/register', {
    username: 'alice',
    password: PASSWORD,
    code: INVITE,
  });
  expect(res.status).toBe(201);
  return cookieOf(res);
}
const login = async (e: TestEnv) =>
  cookieOf(await post(e, '/api/auth/login', { username: 'alice', password: PASSWORD }));

describe('issue #44 · server-side session revocation', () => {
  it('a copy of the cookie stops working after logout (the reported repro)', async () => {
    const e = env();
    await signUp(e);
    const copy = await login(e);
    expect((await me(e, copy)).status).toBe(200);

    const out = await post(e, '/api/auth/logout', {}, copy);
    expect(out.status).toBe(200);
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0');

    expect((await me(e, copy)).status).toBe(401);
    expect((await trips(e, copy)).status).toBe(401);
  });

  it('logging out one device leaves the other devices signed in', async () => {
    const e = env();
    const laptop = await signUp(e);
    const phone = await login(e);
    await post(e, '/api/auth/logout', {}, phone);
    expect((await me(e, phone)).status).toBe(401);
    expect((await me(e, laptop)).status).toBe(200);
  });

  it('"Thoát trên các thiết bị khác" deletes the other rows, keeps this one', async () => {
    const e = env();
    const a = await signUp(e);
    const b = await login(e);
    const res = await post(e, '/api/auth/logout-others', {}, a);
    expect(res.status).toBe(200);
    const aNew = cookieOf(res);
    expect(payloadOf(aNew).sid).toBe(payloadOf(a).sid);
    expect((await me(e, b)).status).toBe(401);
    expect((await me(e, aNew)).status).toBe(200);
    const rows = await e.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first<{ n: number }>();
    expect(rows!.n).toBe(1);
  });

  it('a token without a session id (issued before #44) is refused', async () => {
    const e = env();
    const cookie = await signUp(e);
    const { userId } = payloadOf(cookie) as { userId: string };
    // Hand-signed legacy payload: valid signature, no sid.
    const payload = btoa(
      JSON.stringify({ userId, username: 'alice', tv: 0, exp: Date.now() + DAY }),
    );
    const signed = (
      await createSessionToken(SECRET, { sid: 'x', userId, username: 'alice', tv: 0 })
    ).split('.')[1]!;
    expect((await me(e, `__Host-session=${payload}.${signed}`)).status).toBe(401);
  });

  it('a session past its absolute cap is refused, even with a fresh-looking token', async () => {
    const e = env();
    const cookie = await signUp(e);
    const { sid } = payloadOf(cookie) as { sid: string };
    await e.DB.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?')
      .bind(Date.now() - 1, sid)
      .run();
    expect((await me(e, cookie)).status).toBe(401);
  });

  it('sliding renewal never extends a token past the session row’s absolute expiry', async () => {
    const e = env();
    const cookie = await signUp(e);
    const p = payloadOf(cookie) as { sid: string; userId: string };
    const capAt = Date.now() + 3 * DAY; // the session has only 3 days of life left
    await e.DB.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').bind(capAt, p.sid).run();
    // A token due for renewal (2 days left).
    const nearEnd = await createSessionToken(
      SECRET,
      { sid: p.sid, userId: p.userId, username: 'alice', tv: 0 },
      Date.now() - SESSION_TTL_MS + 2 * DAY,
    );
    const res = await me(e, `__Host-session=${nearEnd}`);
    expect(res.status).toBe(200);
    const renewed = res.headers.get('set-cookie');
    expect(renewed).not.toBeNull();
    expect(payloadOf(renewed!.split(';')[0]!).exp).toBeLessThanOrEqual(capAt);
    expect(SESSION_MAX_MS).toBe(90 * DAY);
  });

  it('a password reset drops every session row of the user', async () => {
    const e = env();
    await signUp(e);
    await login(e);
    const reset = await post(e, '/api/auth/reset-password', {
      username: 'alice',
      password: 'mat-khau-moi-dai-12ky-tu',
      code: 'test-reset-code',
    });
    expect(reset.status).toBe(200);
    const rows = await e.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first<{ n: number }>();
    expect(rows!.n).toBe(0);
  });

  it('signing in sweeps EVERY user’s expired rows, not only the signer’s (review PR #46)', async () => {
    const e = env();
    await signUp(e);
    const past = Date.now() - DAY;
    await e.DB.prepare(
      'INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    )
      .bind('stale', 'someone-who-never-came-back', past - DAY, past)
      .run();
    await login(e);
    expect(
      await e.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE id = ?')
        .bind('stale')
        .first<{ n: number }>(),
    ).toEqual({ n: 0 });
  });
});
