import { describe, expect, it } from 'vitest';
import app from './index';
import { testEnv } from './testutil';

/** Real D1 (migrations applied) + direct session tokens — same auth path as production. */
async function authFor(env: ReturnType<typeof testEnv>, userId: string, username: string) {
  const { createSessionToken } = await import('./auth/session');
  // Seed the user row directly; token auth validates against users.token_version.
  env.DB.prepare(
    "INSERT INTO users (id, username, password_hash, token_version, created_at) VALUES (?, ?, '', 0, '2026-01-01')",
  )
    .bind(userId, username)
    .run();
  const token = await createSessionToken('test-session-secret-32-bytes-long!', {
    userId,
    username,
    tv: 0,
  });
  return {
    cookie: `__Host-session=${token}`,
    'content-type': 'application/json',
    origin: 'http://localhost',
    host: 'localhost',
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
