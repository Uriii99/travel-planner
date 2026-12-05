import { describe, expect, it } from 'vitest';
import app from './index';
import { testEnv } from './testutil';

/**
 * Issue #45: a user can delete their own account — needs the session, the exact username
 * and the current password; removes the user row, every trip (soft-deleted too),
 * templates and sessions; other accounts are untouched; attempts are rate-limited.
 */
const INVITE = 'test-invite-code';
const PASSWORD = 'mat-khau-that-la-dai-123';
const origin = { origin: 'https://example.com' };
const host = { host: 'example.com' };
const env = () => testEnv({ INVITE_CODE: INVITE });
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

async function signUp(e: TestEnv, username: string) {
  const res = await post(e, '/api/auth/register', { username, password: PASSWORD, code: INVITE });
  expect(res.status).toBe(201);
  const { user } = (await res.json()) as { user: { id: string } };
  return { id: user.id, cookie: cookieOf(res) };
}

const count = async (e: TestEnv, sql: string, id: string) =>
  (await e.DB.prepare(sql).bind(id).first<{ n: number }>())!.n;

async function seed(e: TestEnv, userId: string) {
  for (const [id, deleted] of [
    [`${userId}-t1`, null],
    [`${userId}-t2`, '2026-12-01T00:00:00.000Z'],
  ] as const) {
    await e.DB.prepare(
      "INSERT INTO trips (id, user_id, data, version, updated_at, deleted_at) VALUES (?, ?, '{}', 1, '2026-12-01', ?)",
    )
      .bind(id, userId, deleted)
      .run();
  }
  await e.DB.prepare(
    "INSERT INTO checklist_templates (id, user_id, name, data) VALUES (?, ?, 'Đi biển', '[]')",
  )
    .bind(`${userId}-tpl`, userId)
    .run();
}

describe('issue #45 · delete own account', () => {
  it('removes the user, all trips (soft-deleted too), templates and sessions', async () => {
    const e = env();
    const alice = await signUp(e, 'alice');
    const bob = await signUp(e, 'bob');
    await seed(e, alice.id);
    await seed(e, bob.id);

    const res = await post(
      e,
      '/api/auth/delete-account',
      { username: 'alice', password: PASSWORD },
      alice.cookie,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');

    for (const sql of [
      'SELECT COUNT(*) AS n FROM users WHERE id = ?',
      'SELECT COUNT(*) AS n FROM trips WHERE user_id = ?',
      'SELECT COUNT(*) AS n FROM checklist_templates WHERE user_id = ?',
      'SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?',
    ]) {
      expect(await count(e, sql, alice.id), sql).toBe(0);
    }
    // Bob is untouched.
    expect(await count(e, 'SELECT COUNT(*) AS n FROM trips WHERE user_id = ?', bob.id)).toBe(2);
    expect(
      (await app.request('/api/auth/me', { headers: { cookie: bob.cookie, ...host } }, e)).status,
    ).toBe(200);
    // Alice's cookie is dead and she can no longer log in; the name is free again.
    expect(
      (await app.request('/api/auth/me', { headers: { cookie: alice.cookie, ...host } }, e)).status,
    ).toBe(401);
    expect(
      (await post(e, '/api/auth/login', { username: 'alice', password: PASSWORD })).status,
    ).toBe(401);
  });

  it('wrong password or wrong / other username → 403 (not 401 = dead session), nothing deleted', async () => {
    const e = env();
    const alice = await signUp(e, 'alice');
    await signUp(e, 'bob');
    for (const body of [
      { username: 'alice', password: 'sai-mat-khau-roi' },
      { username: 'Alice', password: PASSWORD },
      { username: 'bob', password: PASSWORD },
    ]) {
      const res = await post(e, '/api/auth/delete-account', body, alice.cookie);
      expect(res.status, JSON.stringify(body)).toBe(403);
    }
    expect(await count(e, 'SELECT COUNT(*) AS n FROM users WHERE id = ?', alice.id)).toBe(1);
  });

  it('needs a session; a foreign origin is refused', async () => {
    const e = env();
    const alice = await signUp(e, 'alice');
    expect(
      (await post(e, '/api/auth/delete-account', { username: 'alice', password: PASSWORD })).status,
    ).toBe(401);
    const foreign = await app.request(
      '/api/auth/delete-account',
      {
        method: 'POST',
        headers: { cookie: alice.cookie, origin: 'https://evil.example', ...host },
        body: JSON.stringify({ username: 'alice', password: PASSWORD }),
      },
      e,
    );
    expect(foreign.status).toBe(403);
  });

  it('attempts share the login rate limit (no password oracle)', async () => {
    const e = env();
    const alice = await signUp(e, 'alice');
    let last = 0;
    for (let i = 0; i < 6; i++) {
      last = (
        await post(
          e,
          '/api/auth/delete-account',
          { username: 'alice', password: `sai-mat-khau-${i}` },
          alice.cookie,
        )
      ).status;
    }
    expect(last).toBe(429);
  });
});
