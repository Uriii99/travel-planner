import { describe, expect, it } from 'vitest';
import app from './index';
import { testEnv } from './testutil';
import { DATA_VERSION } from '../src/types/dataVersion';

/** Real D1 (migrations applied) + direct session tokens — same auth path as production. */
async function authFor(env: ReturnType<typeof testEnv>, userId: string, username: string) {
  const { createSessionToken } = await import('./auth/session');
  // Seed the user row directly; token auth validates against users.token_version.
  env.DB.prepare(
    "INSERT INTO users (id, username, password_hash, token_version, created_at) VALUES (?, ?, '', 0, '2026-01-01')",
  )
    .bind(userId, username)
    .run();
  // …and a live session row (issue #44): the middleware refuses tokens without one.
  const sid = `s-${userId}`;
  await env.DB.prepare(
    'INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, 0, ?)',
  )
    .bind(sid, userId, Date.now() + 86_400_000)
    .run();
  const token = await createSessionToken('test-session-secret-32-bytes-long!', {
    sid,
    userId,
    username,
    tv: 0,
  });
  return {
    cookie: `__Host-session=${token}`,
    'content-type': 'application/json',
    origin: 'http://localhost',
    host: 'localhost',
    'x-data-version': String(DATA_VERSION),
  };
}

const tpl = (id: string) => ({
  id,
  name: 'Đi biển',
  items: [{ text: 'Kem chống nắng', group: 'Đồ dùng' }, { text: 'Áo mưa' }],
});

describe('checklist templates endpoints (GĐ4)', () => {
  it('CRUD round-trip scoped to the owner', async () => {
    const env = testEnv();
    const auth = await authFor(env, 'u-owner', 'owner1');

    let res = await app.request(
      '/api/checklist-templates/t1',
      { method: 'PUT', headers: auth, body: JSON.stringify(tpl('t1')) },
      env,
    );
    expect(res.status).toBe(200);

    res = await app.request('/api/checklist-templates', { headers: { cookie: auth.cookie } }, env);
    const body = (await res.json()) as { templates: { id: string; items: unknown[] }[] };
    expect(body.templates).toHaveLength(1);
    expect(body.templates[0]!.items).toHaveLength(2);

    res = await app.request(
      '/api/checklist-templates/t1',
      { method: 'PUT', headers: auth, body: JSON.stringify({ ...tpl('t1'), name: 'Đi rừng' }) },
      env,
    );
    expect(res.status).toBe(200);
    res = await app.request('/api/checklist-templates', { headers: { cookie: auth.cookie } }, env);
    const updated = (await res.json()) as { templates: { name: string }[] };
    expect(updated.templates[0]!.name).toBe('Đi rừng');

    res = await app.request(
      '/api/checklist-templates/t1',
      { method: 'DELETE', headers: auth },
      env,
    );
    expect(res.status).toBe(200);
    res = await app.request('/api/checklist-templates', { headers: { cookie: auth.cookie } }, env);
    expect(((await res.json()) as { templates: unknown[] }).templates).toHaveLength(0);
  });

  it('userId isolation: another user cannot read, update or delete your template', async () => {
    const env = testEnv();
    const authA = await authFor(env, 'u-a', 'ownerA');
    const authB = await authFor(env, 'u-b', 'intruderB');

    await app.request(
      '/api/checklist-templates/secret1',
      { method: 'PUT', headers: authA, body: JSON.stringify(tpl('secret1')) },
      env,
    );

    let res = await app.request(
      '/api/checklist-templates',
      { headers: { cookie: authB.cookie } },
      env,
    );
    expect(((await res.json()) as { templates: unknown[] }).templates).toHaveLength(0);

    res = await app.request(
      '/api/checklist-templates/secret1',
      {
        method: 'PUT',
        headers: authB,
        body: JSON.stringify({ ...tpl('secret1'), name: 'Bị chiếm' }),
      },
      env,
    );
    expect(res.status).toBe(404);

    await app.request(
      '/api/checklist-templates/secret1',
      { method: 'DELETE', headers: authB },
      env,
    );
    res = await app.request('/api/checklist-templates', { headers: { cookie: authA.cookie } }, env);
    expect(((await res.json()) as { templates: unknown[] }).templates).toHaveLength(1);
  });

  it('rejects invalid bodies with 400', async () => {
    const env = testEnv();
    const auth = await authFor(env, 'u-c', 'ownerC');
    const res = await app.request(
      '/api/checklist-templates/bad',
      { method: 'PUT', headers: auth, body: JSON.stringify({ id: 'bad', name: '', items: [] }) },
      env,
    );
    expect(res.status).toBe(400);
  });
});

describe('checklist templates — hardening (GĐ4)', () => {
  const put = (
    env: ReturnType<typeof testEnv>,
    headers: Record<string, string>,
    id: string,
    body?: unknown,
  ) =>
    app.request(
      `/api/checklist-templates/${id}`,
      { method: 'PUT', headers, body: JSON.stringify(body ?? tpl(id)) },
      env,
    );

  it('requires a session (401) and a same-origin Origin for writes (403)', async () => {
    const env = testEnv();
    const auth = await authFor(env, 'u-a', 'alice');
    let res = await app.request('/api/checklist-templates', {}, env);
    expect(res.status).toBe(401);
    res = await put(
      env,
      { 'content-type': 'application/json', origin: 'http://localhost', host: 'localhost' },
      't1',
    );
    expect(res.status).toBe(401);
    res = await put(env, { ...auth, origin: 'https://evil.example' }, 't1');
    expect(res.status).toBe(403);
    res = await app.request(
      '/api/checklist-templates/t1',
      { method: 'DELETE', headers: { ...auth, origin: 'https://evil.example' } },
      env,
    );
    expect(res.status).toBe(403);
  });

  it('caps templates per user at 50 (409) but still allows updating an existing one', async () => {
    const env = testEnv();
    const auth = await authFor(env, 'u-a', 'alice');
    for (let i = 0; i < 50; i++) expect((await put(env, auth, `t${i}`)).status).toBe(200);
    expect((await put(env, auth, 't-over')).status).toBe(409);
    // Updating one of your own at the cap is fine.
    expect((await put(env, auth, 't3', { ...tpl('t3'), name: 'Sửa' })).status).toBe(200);
    // Another user has their own budget.
    const bob = await authFor(env, 'u-b', 'bob');
    expect((await put(env, bob, 'b1')).status).toBe(200);
  });

  it("a colliding id owned by someone else is 404 and the owner's row is untouched", async () => {
    const env = testEnv();
    const alice = await authFor(env, 'u-a', 'alice');
    const bob = await authFor(env, 'u-b', 'bob');
    expect((await put(env, alice, 'shared')).status).toBe(200);
    expect((await put(env, bob, 'shared', { ...tpl('shared'), name: 'Hijack' })).status).toBe(404);
    const res = await app.request(
      '/api/checklist-templates',
      { headers: { cookie: alice.cookie } },
      env,
    );
    const body = (await res.json()) as { templates: { name: string }[] };
    expect(body.templates[0]!.name).toBe('Đi biển');
  });

  it('rejects oversized templates (> 200 items, text > 500) and id/body mismatch', async () => {
    const env = testEnv();
    const auth = await authFor(env, 'u-a', 'alice');
    const many = {
      ...tpl('t1'),
      items: Array.from({ length: 201 }, (_, i) => ({ text: `m${i}` })),
    };
    expect((await put(env, auth, 't1', many)).status).toBe(400);
    const long = { ...tpl('t1'), items: [{ text: 'x'.repeat(501) }] };
    expect((await put(env, auth, 't1', long)).status).toBe(400);
    expect((await put(env, auth, 't1', tpl('t2'))).status).toBe(400);
  });

  it('skips a stored row with the wrong shape instead of failing the whole list', async () => {
    const env = testEnv();
    const auth = await authFor(env, 'u-a', 'alice');
    expect((await put(env, auth, 'good')).status).toBe(200);
    env.DB.prepare(
      `INSERT INTO checklist_templates (id, name, data, user_id) VALUES ('bad', 'Hỏng', '{"not":"an array"}', 'u-a')`,
    ).run();
    const res = await app.request(
      '/api/checklist-templates',
      { headers: { cookie: auth.cookie } },
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { templates: { id: string }[] };
    expect(body.templates.map((t) => t.id)).toEqual(['good']);
  });
});

describe('trip PUT validates GĐ4 data (bookings, budget, checklist)', () => {
  const trip = (over: Record<string, unknown> = {}) => ({
    id: 'trip-1',
    name: 'Đà Nẵng',
    startDate: '2026-06-01',
    endDate: '2026-06-02',
    days: [
      { id: 'd1', date: '2026-06-01', activities: [] },
      { id: 'd2', date: '2026-06-02', activities: [] },
    ],
    bookings: [],
    expenses: [],
    checklist: [],
    version: 1,
    updatedAt: '2026-05-01T00:00:00.000Z',
    ...over,
  });
  const putTrip = (
    env: ReturnType<typeof testEnv>,
    headers: Record<string, string>,
    body: unknown,
  ) =>
    app.request('/api/trips/trip-1', { method: 'PUT', headers, body: JSON.stringify(body) }, env);
  const booking = (over: Record<string, unknown> = {}) => ({
    id: 'b1',
    type: 'hotel',
    title: 'KS',
    start: '2026-06-01T14:00',
    ...over,
  });

  it('accepts a valid booking + budget + checklist', async () => {
    const env = testEnv();
    const auth = await authFor(env, 'u-a', 'alice');
    const res = await putTrip(
      env,
      auth,
      trip({
        budget: 5_000_000,
        bookings: [booking({ end: '2026-06-02T12:00', cost: 1_200_000, code: 'AB12' })],
        checklist: [{ id: 'c1', text: 'Hộ chiếu', group: 'Giấy tờ', checked: true }],
      }),
    );
    expect(res.status).toBe(201);
  });

  it.each([
    ['malformed start', { bookings: [booking({ start: 'tomorrow' })] }],
    ['impossible date', { bookings: [booking({ start: '2026-02-30T10:00' })] }],
    ['end before start', { bookings: [booking({ end: '2026-06-01T10:00' })] }],
    ['float cost', { bookings: [booking({ cost: 1.5 })] }],
    ['negative budget', { budget: -1 }],
    ['float budget', { budget: 100.5 }],
    ['budget over cap', { budget: 2e12 }],
    ['empty checklist text', { checklist: [{ id: 'c1', text: '', checked: false }] }],
    [
      'too many bookings',
      { bookings: Array.from({ length: 501 }, (_, i) => booking({ id: `b${i}` })) },
    ],
  ])('rejects %s with 400', async (_label, over) => {
    const env = testEnv();
    const auth = await authFor(env, 'u-a', 'alice');
    expect((await putTrip(env, auth, trip(over))).status).toBe(400);
  });
});
