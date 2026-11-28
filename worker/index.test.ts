import { afterEach, describe, expect, it, vi } from 'vitest';
import app from './index';

function mockEnv(first: () => Promise<unknown>): Env {
  const DB = { prepare: () => ({ first, bind: () => ({ first }) }) } as unknown as D1Database;
  return { DB, SESSION_SECRET: 'test-session-secret-32-bytes-long!' } as unknown as Env;
}

const authCookie = async () => {
  const { createSessionToken } = await import('./auth/session');
  return `__Host-session=${await createSessionToken('test-session-secret-32-bytes-long!', { userId: 'u-test', username: 'tester', tv: 0 })}`;
};

const okEnv = () => mockEnv(async () => ({ token_version: 0 }) as never as unknown);

afterEach(() => vi.restoreAllMocks());

describe('GET /api/health', () => {
  it('returns ok when the database responds', async () => {
    const res = await app.request('/api/health', {}, okEnv());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: true });
    expect(Object.keys(body).sort()).toEqual(['ok', 'time']);
  });

  it('returns a generic 500 when the database fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = mockEnv(async () => {
      throw new Error('D1_ERROR: no such table: trips');
    });
    const res = await app.request('/api/health', {}, env);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ok: false, error: 'Database unavailable' });
    expect(text).not.toContain('D1_ERROR');
    expect(log).toHaveBeenCalled();
  });
});

describe('GET /api/geo/resolve', () => {
  const resolve = async (url: string) =>
    app.request(
      `/api/geo/resolve?url=${encodeURIComponent(url)}`,
      { headers: { cookie: await authCookie() } },
      okEnv(),
    );
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

  it('follows a short link to a Google Maps URL', async () => {
    const target = 'https://www.google.com/maps/place/X/@11.9,108.4,15z';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(redirect(target));
    const res = await resolve('https://maps.app.goo.gl/abc');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: target });
    expect(fetchMock).toHaveBeenCalledWith('https://maps.app.goo.gl/abc', { redirect: 'manual' });
  });

  it.each([
    'https://evil.example/x',
    'http://maps.app.goo.gl/abc',
    'https://maps.app.goo.gl.evil.example/x',
    '',
  ])('rejects %s without fetching', async (url) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    expect((await resolve(url)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not follow redirects to other hosts', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(redirect('https://evil.example/maps'));
    expect((await resolve('https://maps.app.goo.gl/abc')).status).toBe(422);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after a few hops and on non-redirects', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(redirect('https://maps.app.goo.gl/loop'));
    expect((await resolve('https://maps.app.goo.gl/abc')).status).toBe(422);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockResolvedValue(new Response('nope', { status: 404 }));
    expect((await resolve('https://maps.app.goo.gl/abc')).status).toBe(422);
  });
});

describe('API hardening', () => {
  it('returns JSON 404 for unknown API routes when authenticated, 401 when not', async () => {
    const anon = await app.request('/api/does-not-exist', {}, okEnv());
    expect(anon.status).toBe(401);
    const res = await app.request(
      '/api/does-not-exist',
      { headers: { cookie: await authCookie() } },
      okEnv(),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  it('sets security headers on every response', async () => {
    for (const path of ['/api/health', '/api/does-not-exist']) {
      const res = await app.request(path, {}, okEnv());
      expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('strict-transport-security')).toContain('max-age=');
      expect(res.headers.get('x-frame-options')).toBeTruthy();
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    }
  });

  it('does not enable CORS', async () => {
    const res = await app.request(
      '/api/health',
      { headers: { Origin: 'https://evil.example' } },
      okEnv(),
    );
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});
