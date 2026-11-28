// @vitest-environment jsdom
/**
 * Behavior tests for review 1.4 (offline-open) and 1.6 (legacy adoption):
 *  - a network failure at boot with a cached user must enter offline-authed mode,
 *    NOT the login screen — the app's whole purpose is working without signal;
 *  - legacy single-user data must be written to the namespaced IndexedDB key BEFORE
 *    the legacy key is dropped.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => mem.get(key)),
  set: vi.fn(async (key: string, value: unknown) => void mem.set(key, value)),
  del: vi.fn(async (key: string) => void mem.delete(key)),
  keys: vi.fn(async () => [...mem.keys()]),
}));

const meMock = vi.fn();
vi.mock('../lib/api', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../lib/api')>();
  return {
    ...orig,
    api: {
      me: (...args: unknown[]) => meMock(...args),
      login: vi.fn(),
      register: vi.fn(),
      resetPassword: vi.fn(),
      logout: vi.fn(),
      listTrips: vi.fn(async () => ({ trips: [] })),
      putTrip: vi.fn(),
      deleteTrip: vi.fn(),
    },
  };
});

beforeEach(() => {
  vi.resetModules();
  mem.clear();
  meMock.mockReset();
  localStorage.clear();
});

describe('offline-open (review 1.4)', () => {
  it('network failure + cached user enters offline-authed mode, not the login wall', async () => {
    localStorage.setItem('travel-planner:uid', 'u1');
    localStorage.setItem('travel-planner:uname', 'bob');
    meMock.mockRejectedValue(new TypeError('fetch failed'));
    const { useAuth } = await import('./auth');
    await useAuth.getState().check();
    const s = useAuth.getState();
    expect(s.status).toBe('authed');
    expect(s.user?.username).toBe('bob');
    expect(s.unreachable).toBe(true);
  });

  it('network failure WITHOUT a cached user still lands on the login screen', async () => {
    meMock.mockRejectedValue(new TypeError('fetch failed'));
    const { useAuth } = await import('./auth');
    await useAuth.getState().check();
    expect(useAuth.getState().status).toBe('guest');
  });

  it('a 5xx sets serverError (retry screen) instead of degrading to guest', async () => {
    localStorage.setItem('travel-planner:uid', 'u1');
    const { ApiError } = await import('../lib/api');
    meMock.mockRejectedValue(new ApiError(500, 'server error'));
    const { useAuth } = await import('./auth');
    await useAuth.getState().check();
    const s = useAuth.getState();
    expect(s.serverError).toBe(true);
    expect(s.status).not.toBe('guest');
  });
});

describe('adoptLegacyData (review 1.6)', () => {
  it('writes legacy data to the namespaced key BEFORE dropping the legacy key', async () => {
    localStorage.setItem('travel-planner:uid', 'u1');
    const legacyPayload = JSON.stringify({
      state: {
        trips: [
          {
            id: 'legacy1',
            name: 'Chuyến cũ',
            startDate: '2025-01-01',
            endDate: '2025-01-02',
            days: [],
            bookings: [],
            expenses: [],
            checklist: [],
            version: 1,
            updatedAt: 'x',
          },
        ],
      },
    });
    // The legacy key lives under the un-namespaced store name.
    mem.set('travel-planner:trips', legacyPayload);

    const order: string[] = [];
    const idb = await import('idb-keyval');
    (idb.set as ReturnType<typeof vi.fn>).mockImplementation(async (k: string, v: unknown) => {
      order.push(`set:${k}`);
      mem.set(k, v);
    });
    (idb.del as ReturnType<typeof vi.fn>).mockImplementation(async (k: string) => {
      order.push(`del:${k}`);
      mem.delete(k);
    });

    await import('./trips'); // bootstraps the store — adoption fires inside persist rehydrate
    await new Promise((r) => setTimeout(r, 100));

    // Legacy content must land under the namespaced key, and the del must come AFTER the set.
    const namespaced = [...mem.keys()].find((k) => k !== 'travel-planner:trips');
    expect(namespaced).toBeDefined();
    const setIdx = order.findIndex((k) => k === `set:${namespaced}`);
    const delIdx = order.indexOf('del:travel-planner:trips');
    expect(setIdx).toBeGreaterThanOrEqual(0);
    expect(delIdx).toBeGreaterThan(setIdx);
    expect(mem.has('travel-planner:trips')).toBe(false);
  });
});
