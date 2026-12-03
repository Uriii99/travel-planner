import { describe, expect, it } from 'vitest';
import app from './index';
import { testEnv } from './testutil';

/**
 * Issue #34: the username is case-SENSITIVE — it must be typed exactly as it was created
 * ("TestUser" ≠ "testuser"), for login and reset-password alike. Two accounts that differ
 * only in case are refused (impersonation / confusion), also at the database level. The
 * per-username rate limit is shared across case variants (no bypass by changing case).
 */
const INVITE = 'test-invite-code';
const RESET = 'test-reset-code';
const PASSWORD = 'mat-khau-that-la-dai-123';
const headers = { origin: 'https://example.com', host: 'example.com' };
const env = () => testEnv({ INVITE_CODE: INVITE, RESET_CODE: RESET });
type TestEnv = ReturnType<typeof env>;

const post = (e: TestEnv, path: string, body: object) =>
  app.request(path, { method: 'POST', headers, body: JSON.stringify(body) }, e);
const register = (e: TestEnv, username: string) =>
  post(e, '/api/auth/register', { username, password: PASSWORD, code: INVITE });
const login = (e: TestEnv, username: string, password = PASSWORD) =>
  post(e, '/api/auth/login', { username, password });

describe('usernames are case-sensitive (issue #34)', () => {
  it('registering keeps the case as typed', async () => {
    const e = env();
    const res = await register(e, 'TestUser');
    expect(res.status).toBe(201);
    expect(((await res.json()) as { user: { username: string } }).user.username).toBe('TestUser');
  });

  it('login works only with the exact case; any other case is the generic 401', async () => {
    const e = env();
    await register(e, 'TestUser');
    expect((await login(e, 'TestUser')).status).toBe(200);
    for (const other of ['testuser', 'TESTUSER', 'testUser']) {
      const res = await login(e, other);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'Invalid credentials' }); // same as a wrong password
    }
  });

  it('a lowercase account (all existing ones) still logs in, but not in capitals', async () => {
    const e = env();
    await register(e, 'alice');
    expect((await login(e, 'alice')).status).toBe(200);
    expect((await login(e, 'Alice')).status).toBe(401);
  });

  it('two accounts that differ only in case are refused (409), both ways', async () => {
    const e = env();
    expect((await register(e, 'Alice')).status).toBe(201);
    expect((await register(e, 'alice')).status).toBe(409);
    expect((await register(e, 'ALICE')).status).toBe(409);
    const e2 = env();
    expect((await register(e2, 'bob')).status).toBe(201);
    expect((await register(e2, 'Bob')).status).toBe(409);
  });

  it('the database itself refuses a case-variant duplicate (unique index on lower(username))', async () => {
    const e = env();
    await register(e, 'Alice');
    const insert = (e as unknown as { DB: D1Database }).DB.prepare(
      "INSERT INTO users (id, username, password_hash, created_at) VALUES ('x', 'aLiCe', 'h', 'now')",
    );
    await expect(insert.run()).rejects.toThrow(/UNIQUE/);
  });

  it('reset-password also needs the exact case', async () => {
    const e = env();
    await register(e, 'TestUser');
    const reset = (username: string) =>
      post(e, '/api/auth/reset-password', {
        username,
        password: 'mat-khau-moi-dai-12ky-tu',
        code: RESET,
      });
    expect((await reset('testuser')).status).toBe(403);
    expect((await reset('TestUser')).status).toBe(200);
    expect((await login(e, 'TestUser', 'mat-khau-moi-dai-12ky-tu')).status).toBe(200);
  });

  it('changing the case does not get around the per-username rate limit', async () => {
    const e = env();
    await register(e, 'Alice');
    for (const variant of ['Alice', 'alice', 'ALICE', 'aLICE', 'AlIcE']) {
      expect((await login(e, variant, 'sai-mat-khau')).status).toBe(401);
    }
    // 5 failures on "alice" in any case → the right name and password are now limited too.
    expect((await login(e, 'Alice')).status).toBe(429);
  });

  it('accepts capitals but still only [A-Za-z0-9._-]', async () => {
    const e = env();
    expect((await register(e, 'Tran.Nhut_99')).status).toBe(201);
    expect((await register(e, 'Trần')).status).toBe(400);
    expect((await register(e, 'has space')).status).toBe(400);
  });
});
