import { describe, expect, it } from 'vitest';
import app from './index';
import { createSessionToken, SESSION_TTL_MS } from './auth/session';
import { testEnv } from './testutil';

/**
 * Session controls (ROADMAP "Kiểm soát phiên đăng nhập"): S1 "Thoát trên các thiết bị
 * khác" and S2 "Ghi nhớ trên máy này" (cookie without Max-Age that renewal must not undo).
 */
const SECRET = 'test-session-secret-32-bytes-long!';
const INVITE = 'test-invite-code';
const PASSWORD = 'mat-khau-that-la-dai-123';
const origin = { origin: 'https://example.com' };
const host = { host: 'example.com' };
const DAY = 24 * 60 * 60 * 1000;

const env = () => testEnv({ INVITE_CODE: INVITE, SESSION_SECRET: SECRET });
type TestEnv = ReturnType<typeof env>;

const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!;
/** The token payload inside a Set-Cookie value. */
const payloadOf = (setCookie: string) =>
  JSON.parse(atob(setCookie.split(';')[0]!.split('=')[1]!.split('.')[0]!)) as Record<
    string,
    unknown
  >;

async function register(e: TestEnv, username = 'alice') {
  const res = await app.request(
    '/api/auth/register',
    {
      method: 'POST',
      headers: { ...origin, ...host },
      body: JSON.stringify({ username, password: PASSWORD, code: INVITE }),
    },
    e,
  );
  expect(res.status).toBe(201);
  const { user } = (await res.json()) as { user: { id: string } };
  const cookie = cookieOf(res);
  // The server-side session id inside the token (issue #44): hand-built tokens reuse it.
  return { id: user.id, cookie, sid: payloadOf(cookie).sid as string };
}

const login = (e: TestEnv, body: object) =>
  app.request(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { ...origin, ...host },
      body: JSON.stringify({ username: 'alice', password: PASSWORD, ...body }),
    },
    e,
  );

const me = (e: TestEnv, cookie: string) =>
  app.request('/api/auth/me', { headers: { cookie, ...host } }, e);

const logoutOthers = (e: TestEnv, cookie: string) =>
  app.request(
    '/api/auth/logout-others',
    { method: 'POST', headers: { cookie, ...origin, ...host } },
    e,
  );

describe('S1 · logout-others', () => {
  it('kills the other session (B) and keeps the calling one (A) via a fresh cookie', async () => {
    const e = env();
    const a = await register(e); // session A (this device)
    const b = cookieOf(await login(e, {})); // session B (the lost phone)
    expect((await me(e, b)).status).toBe(200);

    const res = await logoutOthers(e, a.cookie);
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toHaveLength(1);
    const aNew = cookieOf(res);

    expect((await me(e, b)).status).toBe(401); // B is out
    expect((await me(e, a.cookie)).status).toBe(401); // A's OLD cookie too
    expect((await me(e, aNew)).status).toBe(200); // A, with the new cookie, stays in
  });

  it('needs a session: anonymous → 401; foreign origin → 403', async () => {
    const e = env();
    const a = await register(e);
    expect(
      (
        await app.request(
          '/api/auth/logout-others',
          { method: 'POST', headers: { ...origin, ...host } },
          e,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await app.request(
          '/api/auth/logout-others',
          {
            method: 'POST',
            headers: { cookie: a.cookie, origin: 'https://evil.example', ...host },
          },
          e,
        )
      ).status,
    ).toBe(403);
  });

  it('a session due for renewal still leaves with exactly ONE Set-Cookie (the new tv)', async () => {
    const e = env();
    const a = await register(e);
    const nearEnd = await createSessionToken(
      SECRET,
      { sid: a.sid, userId: a.id, username: 'alice', tv: 0 },
      Date.now() - SESSION_TTL_MS + 2 * DAY, // 2 days left → middleware renews
    );
    const res = await logoutOthers(e, `__Host-session=${nearEnd}`);
    expect(res.status).toBe(200);
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    expect(payloadOf(cookies[0]!).tv).toBe(1);
  });
});

describe('S2 · remember on this device', () => {
  it('remember:false → cookie without Max-Age, token carries rm:false', async () => {
    const e = env();
    await register(e);
    const res = await login(e, { remember: false });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('set-cookie')!;
    expect(setCookie).not.toContain('Max-Age');
    expect(setCookie).toContain('HttpOnly');
    expect(payloadOf(setCookie).rm).toBe(false);
    // Default (true / absent) keeps the 30-day cookie and an unchanged token shape.
    const remembered = (await login(e, {})).headers.get('set-cookie')!;
    expect(remembered).toContain(`Max-Age=${SESSION_TTL_MS / 1000}`);
    expect(payloadOf(remembered)).not.toHaveProperty('rm');
  });

  it('renewal keeps a not-remembered session without Max-Age', async () => {
    const e = env();
    const a = await register(e);
    const nearEnd = await createSessionToken(
      SECRET,
      { sid: a.sid, userId: a.id, username: 'alice', tv: 0, rm: false },
      Date.now() - SESSION_TTL_MS + 2 * DAY,
    );
    const res = await me(e, `__Host-session=${nearEnd}`);
    expect(res.status).toBe(200);
    const renewed = res.headers.get('set-cookie')!;
    expect(renewed).not.toContain('Max-Age');
    expect(payloadOf(renewed).rm).toBe(false);
  });

  it('an old token without rm still verifies and renews as remembered (Max-Age)', async () => {
    const e = env();
    const a = await register(e);
    // Hand-built pre-S2 payload: no rm field at all.
    const old = await createSessionToken(
      SECRET,
      { sid: a.sid, userId: a.id, username: 'alice', tv: 0 },
      Date.now() - SESSION_TTL_MS + 2 * DAY,
    );
    expect(payloadOf(`x=${old}`)).not.toHaveProperty('rm');
    const res = await me(e, `__Host-session=${old}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain(`Max-Age=${SESSION_TTL_MS / 1000}`);
  });

  it('logout-others keeps the not-remembered choice of the calling session', async () => {
    const e = env();
    await register(e);
    const notRemembered = cookieOf(await login(e, { remember: false }));
    const res = await logoutOthers(e, notRemembered);
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('set-cookie')!;
    expect(setCookie).not.toContain('Max-Age');
    expect(payloadOf(setCookie).rm).toBe(false);
  });

  it('remember must be a boolean', async () => {
    const e = env();
    await register(e);
    expect((await login(e, { remember: 'no' })).status).toBe(400);
  });
});
