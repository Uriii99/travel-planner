// @vitest-environment jsdom
/**
 * Code review PR #46, sync side of the two-tab conflict (issue #43):
 * - a trip waiting on a two-tab choice does not re-arm the push queue every 1.5 s;
 * - a delete undone in the store (e.g. "Giữ bản tab kia") no longer goes up as a DELETE.
 * Same harness as sync.1-3a (real engine, controllable api, in-memory IndexedDB).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../types/trip';

// ---------- controllable api mock ----------
type PutResult =
  | { type: 'ok'; version?: number }
  | { type: 'error'; status: number; body?: unknown }
  | { type: 'network' }
  | { type: 'hang' };
const resultsById = new Map<string, PutResult[]>();
const putCalls: Trip[] = [];
let resolveHung: ((v: { version: number; updatedAt: string }) => void) | null = null;
void resolveHung;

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
        if (next.type === 'hang')
          return new Promise((res) => {
            resolveHung = res;
          });
        if (next.type === 'network') throw new TypeError('fetch failed');
        if (next.type === 'error') throw new ApiError(next.status, 'err', next.body);
        return { version: next.version ?? trip.version + 1, updatedAt: new Date().toISOString() };
      }),
      login: vi.fn(),
      logout: vi.fn(),
    },
  };
});

// ---------- in-memory idb ----------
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

type Stores = {
  useTrips: typeof import('./trips').useTrips;
  useSync: typeof import('./sync').useSync;
  useAuth: typeof import('./auth').useAuth;
  startSync: typeof import('./sync').startSync;
  resolveConflictMine: typeof import('./sync').resolveConflictMine;
  _resetSyncForTests: typeof import('./sync')._resetSyncForTests;
};

async function loadStores(): Promise<Stores> {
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
    resolveConflictMine: sync.resolveConflictMine,
    _resetSyncForTests: sync._resetSyncForTests,
  };
}

const flush = async (ms = 1700) => {
  await new Promise((r) => setTimeout(r, ms));
};

describe('sync × two-tab conflicts (review PR #46)', () => {
  beforeEach(async (context) => {
    resultsById.clear();
    putCalls.length = 0;
    localStorage.clear();
    localStorage.setItem('travel-planner:uid', 'u1');
    context.skip(typeof BroadcastChannel === 'undefined');
  });
  let current: Stores | null = null;
  afterEach(() => current?._resetSyncForTests());

  async function boot() {
    const s = await loadStores();
    current = s;
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    return s;
  }

  it('a trip in a tab conflict is held back WITHOUT re-arming the queue every 1.5 s', async () => {
    const s = await boot();
    s.useTrips.setState({ trips: [trip('t1')] });
    s.startSync();
    await flush();
    putCalls.length = 0;
    const t = s.useTrips.getState().trips[0]!;
    s.useTrips.setState({
      tabConflicts: [{ id: 't1', mine: t, theirs: { ...t, name: 'Tab kia' } }],
    });
    let drains = 0;
    const stop = s.useSync.subscribe((st, prev) => {
      if (st.saving && !prev.saving) drains++;
    });
    s.useTrips.getState().updateTrip('t1', (x) => ({ ...x, name: 'Sửa trong lúc xung đột' }));
    await flush(5000);
    stop();
    expect(putCalls).toEqual([]); // held back
    expect(drains).toBeLessThanOrEqual(1); // one skipped drain, not one every 1.5 s
  }, 10_000);

  it('a delete undone in the store goes up as a PUT, never a DELETE', async () => {
    const s = await boot();
    s.useTrips.setState({ trips: [trip('t1')] });
    s.startSync();
    await flush();
    const { api } = await import('../lib/api');
    window.dispatchEvent(new Event('offline'));
    const kept = s.useTrips.getState().trips[0]!;
    s.useTrips.getState().deleteTrip('t1');
    await flush(100);
    expect(s.useSync.getState().meta['t1']?.pendingDelete).toBe(true);
    s.useTrips.setState({ trips: [{ ...kept, name: 'Giữ bản tab kia' }] }); // comes back
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(vi.mocked(api.deleteTrip)).not.toHaveBeenCalled();
    expect(putCalls.at(-1)?.name).toBe('Giữ bản tab kia');
  }, 10_000);
});
