import { describe, expect, it } from 'vitest';
import app from './index';
import { USER_LIMIT } from './auth/rateLimit';
import { testEnv } from './testutil';

/**
 * Issue #109 "Đổi mật khẩu": a signed-in user changes the password with the current one.
 * Every other device is signed out; this one stays in with a fresh cookie.
 */
const SECRET = 'test-session-secret-32-bytes-long!';
const INVITE = 'test-invite-code';
const OLD = 'mat-khau-cu-that-la-dai-123';
const NEW = 'mat-khau-moi-cung-rat-dai-456';
const origin = { origin: 'https://example.com' };
const host = { host: 'example.com' };

const env = () => testEnv({ INVITE_CODE: INVITE, SESSION_SECRET: SECRET });
type TestEnv = ReturnType<typeof env>;
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!;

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

async function register(e: TestEnv) {
  const res = await post(e, '/api/auth/register', {
    username: 'alice',
    password: OLD,
    code: INVITE,
  });
  expect(res.status).toBe(201);
  return cookieOf(res);
}
const login = (e: TestEnv, password: string) =>
  post(e, '/api/auth/login', { username: 'alice', password });
const me = (e: TestEnv, cookie: string) =>
  app.request('/api/auth/me', { headers: { cookie, ...host } }, e);
const change = (e: TestEnv, cookie: string | undefined, body: object) =>
  post(e, '/api/auth/change-password', body, cookie);

describe('#109 · change-password', () => {
  it('sets the new password, signs out other devices and keeps this one', async () => {
    const e = env();
    const a = await register(e); // this device
    const b = cookieOf(await login(e, OLD)); // another device

    const res = await change(e, a, { currentPassword: OLD, newPassword: NEW });
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toHaveLength(1);
    const aNew = cookieOf(res);

    expect((await me(e, aNew)).status).toBe(200); // this device stays in
    expect((await me(e, a)).status).toBe(401); // its old cookie is dead
    expect((await me(e, b)).status).toBe(401); // the other device is out
    expect((await login(e, OLD)).status).toBe(401);
    expect((await login(e, NEW)).status).toBe(200);
  });

  it('refuses a wrong current password with 403 (not 401) and changes nothing', async () => {
    const e = env();
    const a = await register(e);
    const res = await change(e, a, { currentPassword: 'sai-mat-khau-roi-nhe', newPassword: NEW });
    expect(res.status).toBe(403);
    expect((await me(e, a)).status).toBe(200);
    expect((await login(e, OLD)).status).toBe(200);
  });

  it('needs a session', async () => {
    const e = env();
    await register(e);
    const res = await change(e, undefined, { currentPassword: OLD, newPassword: NEW });
    expect(res.status).toBe(401);
  });

  it('refuses a short new password and the same password', async () => {
    const e = env();
    const a = await register(e);
    expect((await change(e, a, { currentPassword: OLD, newPassword: 'ngan-qua' })).status).toBe(
      400,
    );
    const same = await change(e, a, { currentPassword: OLD, newPassword: OLD });
    expect(same.status).toBe(400);
    expect(await same.json()).toEqual({ error: 'Same password' });
  });

  it('shares the login rate limit', async () => {
    const e = env();
    const a = await register(e);
    let last = 0;
    for (let i = 0; i <= USER_LIMIT; i++) {
      last = (await change(e, a, { currentPassword: `sai-${i}-mat-khau`, newPassword: NEW }))
        .status;
    }
    expect(last).toBe(429);
  });

  it('two changes at once (review PR #115): one wins, the other writes nothing (409)', async () => {
    const e = env();
    const a = await register(e); // the owner
    const b = cookieOf(await login(e, OLD)); // someone else who knows the old password
    const [ra, rb] = await Promise.all([
      change(e, a, { currentPassword: OLD, newPassword: NEW }),
      change(e, b, { currentPassword: OLD, newPassword: 'mat-khau-cua-ke-xau-789' }),
    ]);
    const statuses = [ra.status, rb.status].sort();
    expect(statuses).toEqual([200, 409]);
    const winner = ra.status === 200 ? NEW : 'mat-khau-cua-ke-xau-789';
    const loser = ra.status === 200 ? 'mat-khau-cua-ke-xau-789' : NEW;
    expect((await login(e, winner)).status).toBe(200);
    expect((await login(e, loser)).status).toBe(401);
    // The loser got no cookie: its 409 sets nothing.
    expect((ra.status === 409 ? ra : rb).headers.get('set-cookie')).toBeNull();
  });

  it('a session revoked meanwhile cannot change the password (409, nothing written)', async () => {
    const e = env();
    const a = await register(e);
    const b = cookieOf(await login(e, OLD));
    // B's request is in flight when A signs the other devices out.
    const pending = change(e, b, { currentPassword: OLD, newPassword: NEW });
    const out = await post(e, '/api/auth/logout-others', {}, a);
    expect(out.status).toBe(200);
    const res = await pending;
    expect([401, 409]).toContain(res.status); // 401 if the middleware already saw it
    expect((await login(e, OLD)).status).toBe(200);
    expect((await login(e, NEW)).status).toBe(401);
  });
});
