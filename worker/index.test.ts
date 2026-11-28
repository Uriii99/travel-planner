import { afterEach, describe, expect, it, vi } from 'vitest';
import app from './index';

function mockEnv(first: () => Promise<unknown>): Env {
  const DB = { prepare: () => ({ first }) } as unknown as D1Database;
  return { DB } as Env;
}

const okEnv = () => mockEnv(async () => null);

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

describe('API hardening', () => {
  it('returns JSON 404 for unknown API routes', async () => {
    const res = await app.request('/api/does-not-exist', {}, okEnv());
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
