// @vitest-environment jsdom
/**
 * Issue #45: after the server deletes the account, this device keeps nothing of it — the
 * namespaced IndexedDB data and the account pin are wiped, then the page reloads. A
 * failed request leaves everything in place and returns a message.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => mem.get(key)),
  set: vi.fn(async (key: string, value: unknown) => void mem.set(key, value)),
  del: vi.fn(async (key: string) => void mem.delete(key)),
  keys: vi.fn(async () => [...mem.keys()]),
}));

const deleteMock = vi.fn();
vi.mock('../lib/api', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../lib/api')>();
  return {
    ...orig,
    api: { ...orig.api, deleteAccount: (...a: unknown[]) => deleteMock(...a) },
  };
});

const reload = vi.fn();
beforeEach(() => {
  vi.resetModules();
  mem.clear();
  deleteMock.mockReset();
  reload.mockReset();
  localStorage.clear();
  Object.defineProperty(window, 'location', {
    value: { ...window.location, reload },
    configurable: true,
  });
  // Signed in as u1: the stores' IndexedDB keys are namespaced by this id.
  localStorage.setItem('travel-planner:uid', 'u1');
  localStorage.setItem('travel-planner:uname', 'bob');
  for (const k of ['trips', 'syncmeta', 'templates'])
    mem.set(`travel-planner:${k}:u1`, '{"state":{}}');
});

describe('deleteAccount (issue #45)', () => {
  it('success: wipes this account’s local data and pin, then reloads', async () => {
    deleteMock.mockResolvedValue({ ok: true });
    const { useAuth } = await import('./auth');
    const err = await useAuth.getState().deleteAccount('bob', 'mot-mat-khau-dai');
    expect(err).toBeNull();
    expect(deleteMock).toHaveBeenCalledWith('bob', 'mot-mat-khau-dai');
    expect([...mem.keys()].filter((k) => k.endsWith(':u1'))).toEqual([]);
    expect(localStorage.getItem('travel-planner:uid')).toBeNull();
    expect(useAuth.getState().status).toBe('guest');
    expect(reload).toHaveBeenCalled();
  });

  it('a wrong password keeps everything and says so', async () => {
    const { ApiError } = await import('../lib/api');
    deleteMock.mockRejectedValue(new ApiError(403, 'Invalid credentials'));
    const { useAuth } = await import('./auth');
    const err = await useAuth.getState().deleteAccount('bob', 'sai');
    expect(err).toMatch(/mật khẩu không đúng/);
    expect(mem.size).toBe(3);
    expect(localStorage.getItem('travel-planner:uid')).toBe('u1');
    expect(reload).not.toHaveBeenCalled();
  });

  it('a 401 means the SESSION is gone (not a wrong password): re-checked, then signed out', async () => {
    const { ApiError, api } = await import('../lib/api');
    deleteMock.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    const { useAuth } = await import('./auth');
    useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'bob' } });
    const err = await useAuth.getState().deleteAccount('bob', 'mot-mat-khau-dai');
    expect(err).toMatch(/Phiên đăng nhập hết hạn/);
    expect(err).not.toMatch(/mật khẩu không đúng/);
    expect(useAuth.getState()).toMatchObject({ status: 'guest', expired: true });
    expect(mem.size).toBe(3); // nothing wiped: the account still exists
  });
});
