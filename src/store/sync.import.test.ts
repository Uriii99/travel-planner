// @vitest-environment jsdom
/**
 * GĐ5 import through the REAL sync engine (same harness as sync.phase4.test.ts): an
 * import merged while offline is stored in THIS user's IndexedDB namespace, stays
 * queued, and is pushed complete when the network returns; an import as a new trip
 * syncs as a creation; undo puts the trip back and syncs that too.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../types/trip';

const putCalls: Trip[] = [];
let failWithNetwork = false;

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
        if (failWithNetwork) throw new TypeError('fetch failed');
        putCalls.push(structuredClone(trip));
        return { version: trip.version + 1, updatedAt: new Date().toISOString() };
      }),
      login: vi.fn(),
      logout: vi.fn(),
    },
  };
});

const idbWrites: string[] = [];
vi.mock('idb-keyval', () => {
  const map = new Map<string, unknown>();
  return {
    get: vi.fn(async (k: string) => map.get(k)),
    set: vi.fn(async (k: string, v: unknown) => {
      idbWrites.push(k);
      map.set(k, v);
    }),
    del: vi.fn(async (k: string) => void map.delete(k)),
  };
});

const flush = (ms = 1700) => new Promise((r) => setTimeout(r, ms));
const PASTED = [
  'Ngày\tGiờ\tHoạt động\tChi phí',
  '10/3\t8h\tPhở\t50k',
  '\t14h\tLăng Tự Đức\t150k',
].join('\n');

async function boot() {
  vi.resetModules();
  const [trips, sync, auth, ops, apply, pipeline, sources] = await Promise.all([
    import('./trips'),
    import('./sync'),
    import('./auth'),
    import('./tripOps'),
    import('../lib/import/apply'),
    import('../lib/import/pipeline'),
    import('../lib/import/sources/index'),
  ]);
  auth.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
  const rowsFromPaste = () => {
    const src = sources.parseSource({ kind: 'text', text: PASTED });
    if (src.kind === 'tripJson') throw new Error('unexpected');
    return pipeline.buildRows(src, { year: 2026 });
  };
  return { trips: trips.useTrips, sync, ops, apply, rowsFromPaste };
}

describe('GĐ5 import through the sync queue', () => {
  let reset: (() => void) | null = null;
  beforeEach((context) => {
    putCalls.length = 0;
    idbWrites.length = 0;
    failWithNetwork = false;
    localStorage.clear();
    localStorage.setItem('travel-planner:uid', 'u1');
    context.skip(typeof BroadcastChannel === 'undefined');
  });
  afterEach(() => reset?.());

  it('merge while offline → stored under this user, queued, pushed complete when online; undo syncs too', async () => {
    const { trips, sync, ops, apply, rowsFromPaste } = await boot();
    reset = sync._resetSyncForTests;
    const base = ops.createTrip({ name: 'Huế', startDate: '2026-03-10', endDate: '2026-03-11' });
    trips.setState({ trips: [base] });
    sync.startSync();
    await flush();
    const original = trips.getState().trips[0]!;

    failWithNetwork = true;
    window.dispatchEvent(new Event('offline'));
    const target = { kind: 'existing' as const, trip: original, extend: false };
    const result = apply.applyImport(apply.annotateForTarget(rowsFromPaste(), target), target);
    if (!result.ok) throw new Error(result.error);
    trips.getState().updateTrip(original.id, () => result.trip);
    await flush();
    expect(sync.useSync.getState().meta[original.id]?.dirty).toBe(true);
    expect(idbWrites).toContain('travel-planner:trips:u1');
    expect(idbWrites.some((k) => k.startsWith('travel-planner:trips:') && !k.endsWith(':u1'))).toBe(
      false,
    );

    failWithNetwork = false;
    window.dispatchEvent(new Event('online'));
    await flush();
    const pushed = putCalls.at(-1)!;
    expect(pushed.id).toBe(original.id);
    expect(pushed.days[0]!.activities.map((a) => [a.startTime, a.title, a.plannedCost])).toEqual([
      ['08:00', 'Phở', 50_000],
      ['14:00', 'Lăng Tự Đức', 150_000],
    ]);

    // Undo = put the pre-import trip back (fresh updatedAt) → synced as an edit.
    trips.getState().updateTrip(original.id, () => ({
      ...original,
      updatedAt: new Date().toISOString(),
    }));
    await flush();
    expect(putCalls.at(-1)!.days[0]!.activities).toHaveLength(0);
  }, 20_000);

  it('import as a NEW trip syncs as a creation (version 1)', async () => {
    const { trips, sync, apply, rowsFromPaste } = await boot();
    reset = sync._resetSyncForTests;
    trips.setState({ trips: [] });
    sync.startSync();
    await flush();
    const result = apply.applyImport(rowsFromPaste(), {
      kind: 'new',
      name: 'Huế',
      startDate: '2026-01-01',
    });
    if (!result.ok) throw new Error(result.error);
    trips.getState().insertTrip(result.trip);
    await flush();
    expect(putCalls.map((t) => [t.id, t.version])).toEqual([[result.trip.id, 1]]);
    expect(putCalls[0]!.days.map((d) => d.date)).toEqual(['2026-03-10']);
  }, 15_000);
});
