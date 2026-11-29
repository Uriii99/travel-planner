// @vitest-environment jsdom
/**
 * GĐ4 data through the REAL sync engine (same harness as sync.1-1.test.ts): bookings,
 * checklist, expenses and budget edited offline stay queued in this user's IndexedDB
 * namespace and are pushed — complete — once the network is back; a duplicated trip
 * syncs as a brand-new trip and never touches the original.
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

async function boot() {
  vi.resetModules();
  const [trips, sync, auth, ops] = await Promise.all([
    import('./trips'),
    import('./sync'),
    import('./auth'),
    import('./tripOps'),
  ]);
  auth.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
  return { trips: trips.useTrips, sync, ops };
}

describe('GĐ4 edits through the sync queue', () => {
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

  it('offline booking/checklist/expense/budget edits queue, then push complete on reconnect', async () => {
    const { trips, sync, ops } = await boot();
    reset = sync._resetSyncForTests;
    const base = ops.createTrip({ name: 'Huế', startDate: '2026-07-01', endDate: '2026-07-02' });
    trips.setState({ trips: [base] });
    sync.startSync();
    await flush();
    expect(putCalls.at(-1)?.id).toBe(base.id); // created online

    // Airplane mode.
    failWithNetwork = true;
    window.dispatchEvent(new Event('offline'));
    const upd = trips.getState().updateTrip;
    upd(base.id, (t) =>
      ops.addBooking(t, { type: 'train', title: 'SE1', start: '2026-07-01T06:00', code: 'K9' }),
    );
    upd(base.id, (t) => ops.addChecklistItem(t, 'Áo mưa', 'Quần áo'));
    upd(base.id, (t) =>
      ops.addExpense(t, {
        date: '2026-07-01',
        amount: 45_000,
        category: 'food',
        paymentMethod: 'cash',
      }),
    );
    upd(base.id, (t) => ops.updateTripInfo(t, { ...t, budget: 3_000_000 }));
    await flush();
    const before = putCalls.length;
    expect(sync.useSync.getState().meta[base.id]?.dirty).toBe(true); // still queued
    // Persisted locally under THIS user's namespace only.
    expect(idbWrites).toContain('travel-planner:trips:u1');
    expect(idbWrites.some((k) => k.startsWith('travel-planner:trips:') && !k.endsWith(':u1'))).toBe(
      false,
    );

    // Back online: one push carries every offline edit.
    failWithNetwork = false;
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(putCalls.length).toBeGreaterThan(before);
    const pushed = putCalls.at(-1)!;
    expect(pushed.bookings.map((b) => b.code)).toEqual(['K9']);
    expect(pushed.checklist.map((c) => c.text)).toEqual(['Áo mưa']);
    expect(pushed.expenses.map((e) => e.amount)).toEqual([45_000]);
    expect(pushed.budget).toBe(3_000_000);
    expect(sync.useSync.getState().meta[base.id]?.dirty).toBe(false);
  }, 15_000);

  it('a duplicated trip syncs as a NEW trip (own id, version 1) and the original is not re-pushed', async () => {
    const { trips, sync, ops } = await boot();
    reset = sync._resetSyncForTests;
    const original = ops.addChecklistItem(
      ops.createTrip({ name: 'Sa Pa', startDate: '2026-08-01', endDate: '2026-08-03' }),
      'Áo ấm',
    );
    trips.setState({ trips: [original] });
    sync.startSync();
    await flush();
    putCalls.length = 0;

    const copy = ops.duplicateTrip(trips.getState().trips[0]!);
    trips.getState().insertTrip(copy);
    await flush();
    expect(putCalls.map((t) => t.id)).toEqual([copy.id]);
    expect(putCalls[0]!.version).toBe(1);
    expect(putCalls[0]!.name).toBe('Sa Pa (bản sao)');
    expect(trips.getState().trips).toHaveLength(2);
  }, 15_000);
});
