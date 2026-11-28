// @vitest-environment jsdom
/** drainQueue vs a 400: the malformed trip must leave the retry loop (review phase-3 1.1). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../types/trip';

/** Trips whose name contains "BADTRIP" are rejected with 400 — stand-in for schema-invalid data. */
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
        if (trip.name.includes('BADTRIP')) throw new ApiError(400, 'invalid');
        return { version: trip.version + 1, updatedAt: new Date().toISOString() };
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

const flush = (ms = 2200) => new Promise((r) => setTimeout(r, ms));

describe('drainQueue vs 400 (review phase-3 1.1)', () => {
  beforeEach((context) => {
    putCalls.length = 0;
    localStorage.clear();
    localStorage.setItem('travel-planner:uid', 'u1');
    context.skip(typeof BroadcastChannel === 'undefined');
  });

  let reset: (() => void) | null = null;
  afterEach(() => reset?.());

  async function boot() {
    vi.resetModules();
    const [trips, sync, auth] = await Promise.all([
      import('./trips'),
      import('./sync'),
      import('./auth'),
    ]);
    reset = sync._resetSyncForTests;
    auth.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    sync.startSync();
    return { trips, sync };
  }

  it('marks a 400-rejected trip invalid, stops retrying, and does not block healthy trips', async () => {
    const { trips, sync } = await boot();
    const bad = trips.useTrips
      .getState()
      .addTrip({ name: 'BADTRIP malformed', startDate: '2026-01-01', endDate: '2026-01-03' });
    trips.useTrips
      .getState()
      .addTrip({ name: 'healthy', startDate: '2026-01-01', endDate: '2026-01-03' });
    await flush();

    expect(sync.useSync.getState().invalidTrips[bad.id]).toBe(true);
    expect(putCalls.some((c) => c.name === 'healthy')).toBe(true); // healthy trip got through
    // Critical: no infinite resend loop — bad1 is attempted once, then leaves the queue.
    const before = putCalls.filter((c) => c.id === bad.id).length;
    await flush();
    expect(putCalls.filter((c) => c.id === bad.id).length).toBe(before);
  }, 12000);

  it('a fresh edit re-arms the invalid trip; success clears the banner', async () => {
    const { trips, sync } = await boot();
    const bad = trips.useTrips
      .getState()
      .addTrip({ name: 'BADTRIP malformed', startDate: '2026-01-01', endDate: '2026-01-03' });
    await flush();
    expect(sync.useSync.getState().invalidTrips[bad.id]).toBe(true);

    // User fixes the data — the next drain retries and the success clears the invalid flag.
    trips.useTrips.getState().updateTrip(bad.id, (t) => ({ ...t, name: 'fixed now' }));
    await flush();
    expect(sync.useSync.getState().invalidTrips[bad.id]).toBeUndefined();
    expect(
      putCalls.filter((c) => c.id === bad.id && c.name === 'fixed now').length,
    ).toBeGreaterThanOrEqual(1);
  }, 12000);
});
