// @vitest-environment jsdom
/**
 * #74: a 426 from the server means this build is older than the data. Sync stops (no retry
 * loop), the trip stays dirty on the device, and useSync.mustUpdate tells the app to ask for
 * an update. Same controllable api/idb mocks as sync.1-3b.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../types/trip';

type PutResult = { type: 'ok'; version?: number } | { type: 'error'; status: number };
const resultsById = new Map<string, PutResult[]>();
const putFor = (id: string, r: PutResult) => {
  if (!resultsById.has(id)) resultsById.set(id, []);
  resultsById.get(id)!.push(r);
};
const putCalls: Trip[] = [];

vi.mock('../lib/api', () => {
  class ApiError extends Error {
    constructor(
      public status: number,
      message: string,
      public body?: unknown,
    ) {
      super(message);
    }
  }
  return {
    ApiError,
    isNetworkError: (err: unknown) => err instanceof TypeError,
    api: {
      me: vi.fn(),
      listTrips: vi.fn(async () => ({ trips: [] })),
      getTrip: vi.fn(),
      deleteTrip: vi.fn(async () => ({ ok: true })),
      putTrip: vi.fn(async (trip: Trip) => {
        putCalls.push(structuredClone(trip));
        const next = resultsById.get(trip.id)?.shift() ?? { type: 'ok' as const };
        if (next.type === 'error') throw new ApiError(next.status, 'upgrade');
        return { version: next.version ?? trip.version + 1, updatedAt: new Date().toISOString() };
      }),
      login: vi.fn(),
      logout: vi.fn(),
    },
  };
});

vi.mock('idb-keyval', () => {
  const map = new Map<string, unknown>();
  return {
    get: vi.fn(async (k: string) => map.get(k)),
    set: vi.fn(async (k: string, v: unknown) => void map.set(k, v)),
    del: vi.fn(async (k: string) => void map.delete(k)),
  };
});

const trip = (id: string, version = 0): Trip => ({
  id,
  name: `Chuyến ${id}`,
  startDate: '2026-01-01',
  endDate: '2026-01-03',
  days: [],
  bookings: [],
  expenses: [],
  checklist: [],
  version,
  updatedAt: '2026-01-01T00:00:00.000Z',
});

async function loadStores() {
  vi.resetModules();
  const [trips, sync, auth] = await Promise.all([
    import('./trips'),
    import('./sync'),
    import('./auth'),
  ]);
  return {
    useTrips: trips.useTrips,
    useSync: sync.useSync,
    useAuth: auth.useAuth,
    startSync: sync.startSync,
    _resetSyncForTests: sync._resetSyncForTests,
  };
}

const flush = async (ms = 1700) => {
  await new Promise((r) => setTimeout(r, ms));
};

describe('#74 · a 426 stops sync and asks for an update', () => {
  beforeEach((context) => {
    resultsById.clear();
    putCalls.length = 0;
    localStorage.clear();
    localStorage.setItem('travel-planner:uid', 'u1');
    context.skip(typeof BroadcastChannel === 'undefined');
  });

  let current: Awaited<ReturnType<typeof loadStores>> | null = null;
  afterEach(() => current?._resetSyncForTests());

  async function boot() {
    const s = await loadStores();
    current = s;
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    return s;
  }

  it('a push refused with 426 is not retried and keeps the edit on the device', async () => {
    const s = await boot();
    putFor('t426', { type: 'error', status: 426 });
    s.useTrips.setState({ trips: [trip('t426', 3)] });
    s.startSync();
    await flush();
    expect(s.useSync.getState().mustUpdate).toBe(true);
    const calls = putCalls.length;
    expect(calls).toBeGreaterThan(0);
    await flush(3000);
    expect(putCalls.length).toBe(calls);
    expect(s.useSync.getState().meta['t426']?.dirty).toBe(true);
    expect(s.useTrips.getState().trips).toHaveLength(1);
  });

  it('a trip fetch refused with 426 during a pull sets the flag, not a network-style "unfetched"', async () => {
    const s = await boot();
    const { api, ApiError } = await import('../lib/api');
    vi.mocked(api.listTrips).mockResolvedValueOnce({
      trips: [
        {
          id: 't-new',
          name: 'Mới',
          startDate: '2026-01-01',
          endDate: '2026-01-02',
          updatedAt: '',
          version: 1,
        },
      ],
    } as never);
    vi.mocked(api.getTrip).mockRejectedValueOnce(new ApiError(426, 'upgrade'));
    s.startSync();
    await flush(400);
    expect(s.useSync.getState().mustUpdate).toBe(true);
    expect(s.useSync.getState().unfetched).toEqual([]);
  });

  it('an edit made after the 426 is still recorded as unsent (dirty)', async () => {
    const s = await boot();
    const { api, ApiError } = await import('../lib/api');
    vi.mocked(api.listTrips).mockRejectedValueOnce(new ApiError(426, 'upgrade'));
    s.startSync();
    await flush(400);
    expect(s.useSync.getState().mustUpdate).toBe(true);
    s.useTrips.setState({ trips: [trip('e-after', 1)] });
    await flush(100);
    expect(s.useSync.getState().meta['e-after']?.dirty).toBe(true);
  });

  it('after the 426 the tab writes only its own entry, not its frozen copy of all meta', async () => {
    const s = await boot();
    const idb = await import('idb-keyval');
    const { api, ApiError } = await import('../lib/api');
    vi.mocked(api.listTrips).mockRejectedValueOnce(new ApiError(426, 'upgrade'));
    s.startSync();
    await flush(400);
    const other = { syncedVersion: 9, dirty: false } as never;
    vi.mocked(idb.get).mockResolvedValueOnce({ 'new-leader-trip': other });
    s.useTrips.setState({ trips: [trip('e-after', 1)] });
    await flush(100);
    const written = vi.mocked(idb.set).mock.calls.at(-1)![1] as Record<string, unknown>;
    expect(written).toHaveProperty('new-leader-trip');
    expect(written).toHaveProperty('e-after');
  });

  it('a pull refused with 426 sets the flag too', async () => {
    const s = await boot();
    const { api, ApiError } = await import('../lib/api');
    vi.mocked(api.listTrips).mockRejectedValueOnce(new ApiError(426, 'upgrade'));
    s.startSync();
    await flush(400);
    expect(s.useSync.getState().mustUpdate).toBe(true);
  });
});
