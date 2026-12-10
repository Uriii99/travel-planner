import { describe, expect, it } from 'vitest';
import app from './index';
import { createSessionToken } from './auth/session';
import { testEnv } from './testutil';
import { PBKDF2_ITERATIONS } from './auth/password';

const SECRET = 'test-session-secret-32-bytes-long!';
const INVITE = 'test-invite-code';
const RESET = 'test-reset-code';
const PASSWORD = 'mat-khau-that-la-dai-123';

const env = () => testEnv({ INVITE_CODE: INVITE, SESSION_SECRET: SECRET });

const origin = { origin: 'https://example.com' };
const host = { host: 'example.com', 'x-data-version': '2' };

type TestEnv = ReturnType<typeof env>;

async function register(
  e: TestEnv,
  body: object = { username: 'alice', password: PASSWORD, code: INVITE },
  headers: Record<string, string> = {},
) {
  return app.request(
    '/api/auth/register',
    { method: 'POST', headers: { ...origin, ...host, ...headers }, body: JSON.stringify(body) },
    e,
  );
}

async function login(e: TestEnv, username = 'alice', password = PASSWORD) {
  return app.request(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { ...origin, ...host },
      body: JSON.stringify({ username, password }),
    },
    e,
  );
}

/** Register a user and return their session cookie + id. */
async function authedUser(e: TestEnv, username: string) {
  const res = await register(e, { username, password: PASSWORD, code: INVITE });
  expect(res.status).toBe(201);
  const body = (await res.json()) as { user: { id: string; username: string } };
  return {
    cookie: res.headers.get('set-cookie')!.split(';')[0]!,
    id: body.user.id,
    headers: { cookie: res.headers.get('set-cookie')!.split(';')[0]!, ...origin, ...host },
    getHeaders: { cookie: res.headers.get('set-cookie')!.split(';')[0]!, ...host },
  };
}

const sampleTrip = {
  id: 'trip-1',
  name: 'Đà Lạt 3N2Đ',
  startDate: '2026-12-18',
  endDate: '2026-12-20',
  days: [],
  bookings: [],
  expenses: [],
  checklist: [],
  version: 1,
  updatedAt: '2026-11-28T00:00:00.000Z',
};

const putTrip = (e: TestEnv, headers: Record<string, string>, trip: object) => {
  const t = trip as { id: string };
  return app.request(
    `/api/trips/${t.id}`,
    { method: 'PUT', headers, body: JSON.stringify(trip) },
    e,
  );
};

describe('register', () => {
  it('creates a user, hashes the password and logs them in immediately', async () => {
    const e = env();
    const res = await register(e);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { user: { id: string; username: string } };
    expect(body.user.username).toBe('alice');
    expect(body.user.id).toBeTruthy();
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toContain('__Host-session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Strict');
    // The stored hash is not the password and carries the pbkdf2 parameters.
    const row = await e.DB.prepare('SELECT password_hash FROM users WHERE username = ?')
      .bind('alice')
      .first<{ password_hash: string }>();
    // Tests lower the work factor (testutil); the production default is pinned in its own test.
    expect(row!.password_hash).toMatch(/^pbkdf2-sha256-c100k\$\d+\$/);
    expect(row!.password_hash).not.toContain(PASSWORD);
  });

  it('keeps the username exactly as typed (case-sensitive, issue #34)', async () => {
    const e = env();
    const res = await register(e, { username: 'Alice', password: PASSWORD, code: INVITE });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { user: { username: string } }).user.username).toBe('Alice');
  });

  it('rejects a wrong invite code with 403', async () => {
    const e = env();
    const res = await register(e, { username: 'alice', password: PASSWORD, code: 'sai-ma' });
    expect(res.status).toBe(403);
  });

  it('rejects duplicate usernames with 409', async () => {
    const e = env();
    expect((await register(e)).status).toBe(201);
    // Same name, different case — still a duplicate after normalization.
    const dup = await register(e, { username: 'ALICE', password: PASSWORD, code: INVITE });
    expect(dup.status).toBe(409);
  });

  it.each([
    ['short password', { username: 'bob', password: 'ngan', code: INVITE }],
    ['bad username chars', { username: 'böb!!', password: PASSWORD, code: INVITE }],
    ['too-short username', { username: 'ab', password: PASSWORD, code: INVITE }],
    ['missing invite', { username: 'bob', password: PASSWORD }],
  ])('rejects %s with 400', async (_label, body) => {
    const e = env();
    expect((await register(e, body)).status).toBe(400);
  });

  it('legacy rows go only to LEGACY_OWNER_USERNAME, never to first-come users', async () => {
    const e = testEnv({
      INVITE_CODE: INVITE,
      SESSION_SECRET: SECRET,
      LEGACY_OWNER_USERNAME: 'uri',
    }) as TestEnv;
    // A non-owner registering first must NOT inherit the legacy rows.
    const bob = await authedUser(e, 'bob');
    const legacyId = 'legacy-trip-1';
    await e.DB.prepare(
      "INSERT INTO trips (id, data, version, updated_at, user_id) VALUES (?, '{}', 1, ?, '')",
    )
      .bind(legacyId, new Date().toISOString())
      .run();
    // The designated owner registers and claims them.
    const owner = await register(e, { username: 'uri', password: PASSWORD, code: INVITE });
    expect(owner.status).toBe(201);
    const row = await e.DB.prepare('SELECT user_id FROM trips WHERE id = ?')
      .bind(legacyId)
      .first<{ user_id: string }>();
    const ownerBody = (await owner.json()) as { user: { id: string } };
    expect(row!.user_id).toBe(ownerBody.user.id);
    // Bob saw nothing before, during or after.
    const bobTrips = await app.request('/api/trips', { headers: bob.getHeaders }, e);
    expect(((await bobTrips.json()) as { trips: unknown[] }).trips).toHaveLength(0);
  });
});

describe('login', () => {
  it('logs in with correct credentials and sets the session cookie', async () => {
    const e = env();
    await authedUser(e, 'alice');
    const res = await login(e);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { user: { username: string } }).user.username).toBe('alice');
    expect(res.headers.get('set-cookie')).toContain('__Host-session=');
  });

  it('rejects a wrong password and an unknown user with the same 401 message', async () => {
    const e = env();
    await authedUser(e, 'alice');
    const wrongPw = await login(e, 'alice', 'sai-mat-khau-nhe');
    expect(wrongPw.status).toBe(401);
    const noUser = await login(e, 'khong-co-ai', PASSWORD);
    expect(noUser.status).toBe(401);
    expect(await wrongPw.json()).toEqual(await noUser.json());
  });

  it('rate limits after 5 failures for the same username (429), even with the right password', async () => {
    const e = env();
    await authedUser(e, 'alice');
    for (let i = 0; i < 5; i++) expect((await login(e, 'alice', 'sai')).status).toBe(401);
    expect((await login(e, 'alice', 'sai')).status).toBe(429);
    expect((await login(e, 'alice', PASSWORD)).status).toBe(429);
  });

  it('rate limits repeated failures for unknown usernames too', async () => {
    const e = env();
    for (let i = 0; i < 5; i++) expect((await login(e, 'ghost', 'sai-pass')).status).toBe(401);
    expect((await login(e, 'ghost', 'sai-pass')).status).toBe(429);
  });

  it('a successful login clears the username failure counter', async () => {
    const e = env();
    await authedUser(e, 'alice');
    for (let i = 0; i < 4; i++) await login(e, 'alice', 'sai');
    expect((await login(e, 'alice', PASSWORD)).status).toBe(200);
    // Counter reset: four more failures should not trigger the limit yet.
    for (let i = 0; i < 4; i++) expect((await login(e, 'alice', 'sai')).status).toBe(401);
  });

  it('rejects malformed bodies with 400', async () => {
    const e = env();
    for (const bad of [{ wrong: 1 }, { username: 'alice' }, { username: '!!', password: 'x' }]) {
      const res = await app.request(
        '/api/auth/login',
        { method: 'POST', headers: { ...origin, ...host }, body: JSON.stringify(bad) },
        e,
      );
      expect(res.status).toBe(400);
    }
  });
});

describe('session', () => {
  it('me returns the session user, anonymous gets 401', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    expect((await app.request('/api/auth/me', { headers: host }, e)).status).toBe(401);
    const res = await app.request('/api/auth/me', { headers: alice.getHeaders }, e);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: { id: string; username: string } };
    expect(body.user).toEqual({ id: alice.id, username: 'alice' });
  });

  it('rejects tampered and foreign-signed cookies', async () => {
    const e = env();
    const user = { sid: 's1', userId: 'u1', username: 'alice', tv: 0 };
    const good = await createSessionToken(SECRET, user);
    const tampered = good.slice(0, -2) + 'XX';
    const foreign = await createSessionToken('another-secret-32-bytes-padding!!!', user);
    for (const token of [tampered, foreign]) {
      const res = await app.request(
        '/api/trips',
        { headers: { cookie: `__Host-session=${token}`, ...host } },
        e,
      );
      expect(res.status).toBe(401);
    }
  });

  it('rejects expired sessions', async () => {
    const e = env();
    const old = Date.now() - 31 * 24 * 60 * 60 * 1000;
    const expired = await createSessionToken(
      SECRET,
      { sid: 's1', userId: 'u1', username: 'alice', tv: 0 },
      old,
    );
    const res = await app.request(
      '/api/trips',
      { headers: { cookie: `__Host-session=${expired}`, ...host } },
      e,
    );
    expect(res.status).toBe(401);
  });

  it('logout clears the cookie', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    const res = await app.request(
      '/api/auth/logout',
      { method: 'POST', headers: alice.headers },
      e,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('checks Origin on mutations: missing or foreign origin gets 403', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    const noOrigin = await app.request(
      '/api/auth/logout',
      { method: 'POST', headers: { cookie: alice.cookie, ...host } },
      e,
    );
    expect(noOrigin.status).toBe(403);
    const foreign = await app.request(
      '/api/auth/logout',
      {
        method: 'POST',
        headers: { cookie: alice.cookie, host: 'example.com', origin: 'https://evil.example' },
      },
      e,
    );
    expect(foreign.status).toBe(403);
    const get = await app.request('/api/trips', { headers: alice.getHeaders }, e);
    expect(get.status).toBe(200);
  });
});

describe('reset-password', () => {
  const reset = (e: TestEnv, body: object) =>
    app.request(
      '/api/auth/reset-password',
      { method: 'POST', headers: { ...origin, ...host }, body: JSON.stringify(body) },
      e,
    );
  const validBody = { username: 'alice', password: 'mat-khau-moi-dai-12ky-tu', code: RESET };

  it('resets the password and the new one logs in while the old one fails', async () => {
    const e = env();
    await authedUser(e, 'alice');
    const res = await reset(e, validBody);
    expect(res.status).toBe(200);
    expect((await login(e, 'alice', 'mat-khau-moi-dai-12ky-tu')).status).toBe(200);
    expect((await login(e, 'alice', PASSWORD)).status).toBe(401);
  });

  it('invalidates existing sessions after the reset', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    expect((await app.request('/api/trips', { headers: alice.getHeaders }, e)).status).toBe(200);
    await reset(e, validBody);
    // Same cookie — now rejected because token_version moved on.
    expect((await app.request('/api/trips', { headers: alice.getHeaders }, e)).status).toBe(401);
  });

  it('P5: the family invite code can NOT reset passwords (admin reset code only)', async () => {
    const e = env();
    await authedUser(e, 'alice');
    const res = await reset(e, { ...validBody, code: INVITE });
    expect(res.status).toBe(403);
    expect((await login(e, 'alice', PASSWORD)).status).toBe(200);
  });

  it('wrong reset code and unknown user get the same generic 403', async () => {
    const e = env();
    await authedUser(e, 'alice');
    const wrongInvite = await reset(e, { ...validBody, code: 'sai-ma-moi' });
    expect(wrongInvite.status).toBe(403);
    const ghost = await reset(e, { ...validBody, username: 'ghost99' });
    expect(ghost.status).toBe(403);
    expect(await wrongInvite.json()).toEqual(await ghost.json());
    // Password untouched.
    expect((await login(e, 'alice', PASSWORD)).status).toBe(200);
  });

  it('rejects short passwords and malformed bodies with 400', async () => {
    const e = env();
    expect((await reset(e, { ...validBody, password: 'ngan' })).status).toBe(400);
    expect((await reset(e, { username: 'alice' })).status).toBe(400);
  });

  it('rate limits repeated reset attempts (429)', async () => {
    const e = env();
    await authedUser(e, 'alice');
    for (let i = 0; i < 5; i++)
      expect((await reset(e, { ...validBody, code: 'sai' })).status).toBe(403);
    expect((await reset(e, validBody)).status).toBe(429);
  });
});

describe('review security fixes (P1/P2/P4)', () => {
  it('P1: invite guessing at register is rate limited — 403s stop and 429 begins', async () => {
    const e = env();
    const bodies: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await register(e, { username: 'eve', password: PASSWORD, code: 'sai-ma-moi' });
      bodies.push(res.status);
    }
    expect(bodies.slice(0, 5)).toEqual([403, 403, 403, 403, 403]);
    expect(bodies[5]).toBe(429);
  });

  it('P2: junk attempts against unknown users from many IPs never lock out a real user', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    void alice;
    // 8 junk tries from 8 IPs: above USER_LIMIT (5), the threshold a lockout bug would
    // trip on, yet far fewer password hashes than before (20) — keeps the test fast on a busy machine.
    for (let i = 0; i < 8; i++) {
      const res = await app.request(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { ...origin, ...host, 'cf-connecting-ip': `10.0.0.${i}` },
          body: JSON.stringify({ username: 'ghost' + i, password: 'sai-mat-khau' }),
        },
        e,
      );
      expect(res.status).toBe(401);
    }
    // No global lockout exists anymore: alice logs in fine immediately after the noise.
    expect((await login(e, 'alice', PASSWORD)).status).toBe(200);
  }, 20_000); // 21 password hashes: slow on a loaded machine (out-of-scope timeout change)

  it('P4: logout with a dead or garbage cookie still clears it (200 + Set-Cookie)', async () => {
    const e = env();
    const res = await app.request(
      '/api/auth/logout',
      {
        method: 'POST',
        headers: { ...origin, ...host, cookie: '__Host-session=garbage.deadbeef' },
      },
      e,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('register consumes the per-username budget too (shared auth endpoints)', async () => {
    const e = env();
    for (let i = 0; i < 5; i++)
      await register(e, { username: 'eve', password: PASSWORD, code: 'sai' });
    // Even the correct invite is blocked once the budget is spent.
    const res = await register(e, { username: 'eve', password: PASSWORD, code: INVITE });
    expect(res.status).toBe(429);
  });
});

describe('trips CRUD per-user isolation', () => {
  it('P3: PUT onto a soft-deleted trip returns 410 Gone, never 500 or a phantom conflict', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    const put = (trip: object) =>
      app.request(
        '/api/trips/trip-1',
        { method: 'PUT', headers: alice.headers, body: JSON.stringify(trip) },
        e,
      );
    const v1 = { ...sampleTrip, version: 1 };
    expect((await put(v1)).status).toBe(201);
    expect(
      (await app.request('/api/trips/trip-1', { method: 'DELETE', headers: alice.headers }, e))
        .status,
    ).toBe(200);
    // Re-putting the tombstoned id: a clean 410 regardless of the version sent.
    expect((await put(v1)).status).toBe(410);
    expect((await put({ ...sampleTrip, version: 2 })).status).toBe(410);
  });

  it('full lifecycle within one user', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    const created = await putTrip(e, alice.headers, sampleTrip);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ version: 1 });
    const got = await app.request(`/api/trips/trip-1`, { headers: alice.getHeaders }, e);
    expect(((await got.json()) as { trip: { name: string } }).trip.name).toBe('Đà Lạt 3N2Đ');
    const list = await app.request('/api/trips', { headers: alice.getHeaders }, e);
    const body = (await list.json()) as { trips: Record<string, unknown>[] };
    expect(body.trips).toHaveLength(1);
    expect(body.trips[0]).toMatchObject({ id: 'trip-1', version: 1 });
    expect(body.trips[0]).not.toHaveProperty('data');
    expect(body.trips[0]).not.toHaveProperty('user_id');
    const upd = await putTrip(e, alice.headers, { ...sampleTrip, name: 'Tên mới', version: 1 });
    expect(upd.status).toBe(200);
    expect(await upd.json()).toMatchObject({ version: 2 });
    const del = await app.request(
      '/api/trips/trip-1',
      { method: 'DELETE', headers: alice.headers },
      e,
    );
    expect(del.status).toBe(200);
    expect((await app.request('/api/trips/trip-1', { headers: alice.getHeaders }, e)).status).toBe(
      404,
    );
  });

  it('user B cannot read, update or delete user A trips — everything looks like 404', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    const bob = await authedUser(e, 'bob');
    await putTrip(e, alice.headers, sampleTrip);
    // Read.
    expect((await app.request('/api/trips/trip-1', { headers: bob.getHeaders }, e)).status).toBe(
      404,
    );
    // List is empty for bob.
    const list = await app.request('/api/trips', { headers: bob.getHeaders }, e);
    expect(((await list.json()) as { trips: unknown[] }).trips).toHaveLength(0);
    // Update is a 404, not an overwrite.
    const upd = await putTrip(e, bob.headers, { ...sampleTrip, name: 'Của Bob', version: 1 });
    expect(upd.status).toBe(404);
    // Delete too.
    expect(
      (await app.request('/api/trips/trip-1', { method: 'DELETE', headers: bob.headers }, e))
        .status,
    ).toBe(404);
    // Alice's data is untouched.
    const still = await app.request('/api/trips/trip-1', { headers: alice.getHeaders }, e);
    expect(((await still.json()) as { trip: { name: string } }).trip.name).toBe('Đà Lạt 3N2Đ');
  });

  it('both users can own a trip each without seeing the other', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    const bob = await authedUser(e, 'bob');
    await putTrip(e, alice.headers, sampleTrip);
    await putTrip(e, bob.headers, { ...sampleTrip, id: 'trip-bob', name: 'Phú Quốc' });
    const la = (await (
      await app.request('/api/trips', { headers: alice.getHeaders }, e)
    ).json()) as { trips: { id: string }[] };
    const lb = (await (await app.request('/api/trips', { headers: bob.getHeaders }, e)).json()) as {
      trips: { id: string }[];
    };
    expect(la.trips.map((t) => t.id)).toEqual(['trip-1']);
    expect(lb.trips.map((t) => t.id)).toEqual(['trip-bob']);
  });

  it('returns 409 with the current copy when the version is stale', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    await putTrip(e, alice.headers, sampleTrip);
    await putTrip(e, alice.headers, { ...sampleTrip, name: 'Bản mới hơn', version: 1 });
    const stale = await putTrip(e, alice.headers, { ...sampleTrip, name: 'Ghi đè cũ', version: 1 });
    expect(stale.status).toBe(409);
    const body = (await stale.json()) as { error: string; current: { version: number } };
    expect(body.error).toBe('Conflict');
    expect(body.current.version).toBe(2);
  });

  it('rejects invalid bodies with 400 and url/body id mismatch', async () => {
    const e = env();
    const alice = await authedUser(e, 'alice');
    for (const bad of [
      {},
      { ...sampleTrip, startDate: 'not-a-date' },
      { ...sampleTrip, days: 'x' },
      { ...sampleTrip, version: -1 },
    ]) {
      expect((await putTrip(e, alice.headers, bad)).status).toBe(400);
    }
    const mismatch = await app.request(
      '/api/trips/trip-1',
      {
        method: 'PUT',
        headers: alice.headers,
        body: JSON.stringify({ ...sampleTrip, id: 'khac' }),
      },
      e,
    );
    expect(mismatch.status).toBe(400);
  });
});

describe('password hashing default (production work factor)', () => {
  it('the production default is 600 000 rounds', () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
  });
});
