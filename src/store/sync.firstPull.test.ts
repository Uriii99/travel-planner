// @vitest-environment jsdom
/**
 * First-sync skeleton flag (`useSync.pulling`, review PR #55): raised only for this tab's
 * FIRST pull, dropped as soon as the pull is applied (not after the push), and mirrored to
 * follower tabs over a BroadcastChannel. Same harness as sync.1-1: the real engine with a
 * controllable api and an in-memory idb.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../types/trip';

let releaseList: (() => void) | null = null;
let hangList = false;
let hangPut = false;

vi.mock('../lib/api', () => {
  class ApiError extends Error {
    constructor(
      public status: number,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    ApiError,
    isNetworkError: (err: unknown) => err instanceof TypeError,
    api: {
      me: vi.fn(),
      listTrips: vi.fn(async () => {
        if (hangList) await new Promise<void>((r) => (releaseList = r));
        return { trips: [] };
      }),
      getTrip: vi.fn(),
      deleteTrip: vi.fn(async () => ({ ok: true })),
      putTrip: vi.fn(async (trip: Trip) => {
        if (hangPut) return new Promise(() => {});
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

const localTrip = (id: string): Trip => ({
  id,
  name: `Chuyến ${id}`,
  startDate: '2026-01-01',
  endDate: '2026-01-03',
  days: [],
  bookings: [],
  expenses: [],
  checklist: [],
  version: 0,
  updatedAt: '2026-01-01T00:00:00.000Z',
});

async function loadStores() {
  vi.resetModules();
  const [trips, sync, auth] = await Promise.all([
    import('./trips'),
    import('./sync'),
    import('./auth'),
  ]);
  return { useTrips: trips.useTrips, sync, useAuth: auth.useAuth };
}
/** Another tab holds the leader lock (never granted here); the storage write lock is
 *  free, as in a real browser — a follower still reads and writes its stored trips. */
const followerLocks = {
  request: (name: string, job: () => Promise<void>) =>
    name.endsWith(':write') ? job() : new Promise(() => {}),
};
const flush = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const CHANNEL = 'travel-planner:sync-pull:u1';

describe('first-sync skeleton flag (review PR #55)', () => {
  let reset: (() => void) | null = null;
  const others: BroadcastChannel[] = [];
  const otherTab = () => {
    const c = new BroadcastChannel(CHANNEL);
    others.push(c);
    return c;
  };

  beforeEach((context) => {
    context.skip(typeof BroadcastChannel === 'undefined');
    hangList = false;
    hangPut = false;
    releaseList = null;
    localStorage.clear();
    localStorage.setItem('travel-planner:uid', 'u1');
  });
  afterEach(() => {
    releaseList?.();
    reset?.();
    for (const c of others.splice(0)) c.close();
    vi.unstubAllGlobals();
  });

  it('raised for the first pull only, and dropped before a slow push finishes', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [localTrip('t1')], hydrated: true }); // unpushed local work
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    hangList = true;
    hangPut = true;
    s.sync.startSync();
    await flush();
    expect(s.sync.useSync.getState().pulling).toBe(true);

    releaseList!();
    await flush();
    // the list is applied; the push of t1 still hangs — the skeleton must already be gone
    expect(s.sync.useSync.getState().pulling).toBe(false);
  });

  it('a later pull (online, "Đồng bộ ngay") never brings the skeleton back', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    s.sync.startSync();
    await flush(); // first pull + (empty) push done
    expect(s.sync.useSync.getState().pulling).toBe(false);
    hangList = true;
    const seen: boolean[] = [];
    const unsub = s.sync.useSync.subscribe((st) => seen.push(st.pulling));
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(releaseList).not.toBeNull(); // the second pull really ran
    releaseList!();
    await flush();
    unsub();
    expect(seen).not.toContain(true);
  });

  it('the leader tells other tabs, and answers a tab that opens mid-pull', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    const heard: unknown[] = [];
    const tab = otherTab();
    tab.onmessage = (e) => heard.push(e.data);
    hangList = true;
    s.sync.startSync();
    await flush();
    expect(heard).toContainEqual({ type: 'pull', on: true });

    heard.length = 0;
    tab.postMessage({ type: 'ask' }); // a tab opened while the pull is still running
    await flush();
    expect(heard).toContainEqual({ type: 'pull', on: true });

    releaseList!();
    await flush();
    expect(heard).toContainEqual({ type: 'pull', on: false });
    expect(heard).toContainEqual({ type: 'pulled', unfetched: [] });
    expect(s.sync.useSync.getState().pulled).toBe(true);

    // A tab opened after the first pull learns it is done (review PR #70).
    heard.length = 0;
    tab.postMessage({ type: 'ask' });
    await flush();
    expect(heard).toEqual([{ type: 'pulled', unfetched: [] }]);
  });

  it('"pulled" stays down until a pull really succeeds, and drops on a new login', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    const api = (await import('../lib/api')).api;
    vi.mocked(api.listTrips).mockRejectedValueOnce(new Error('500'));
    s.sync.startSync();
    await flush();
    expect(s.sync.useSync.getState().pulled).toBe(false);
    window.dispatchEvent(new Event('online')); // retried
    await flush();
    expect(s.sync.useSync.getState().pulled).toBe(true);
    s.useAuth.setState({ status: 'guest', user: null });
    hangList = true;
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    await flush();
    expect(s.sync.useSync.getState().pulled).toBe(false);
    releaseList!();
    await flush();
    expect(s.sync.useSync.getState().pulled).toBe(true);
  });

  it('a follower tab mirrors the leader’s flag', async () => {
    // Another tab holds the lock: this one never becomes leader.
    vi.stubGlobal('navigator', {
      ...navigator,
      onLine: true,
      locks: followerLocks,
    });
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    s.sync.startSync();
    const leader = otherTab();
    leader.postMessage({ type: 'pull', on: true });
    await flush();
    expect(s.sync.useSync.getState().pulling).toBe(true);
    leader.postMessage({ type: 'pull', on: false });
    await flush();
    expect(s.sync.useSync.getState().pulling).toBe(false);
    expect(s.sync.useSync.getState().pulled).toBe(false);
    leader.postMessage({ type: 'pullFailed' });
    await flush();
    expect(s.sync.useSync.getState().pullFailed).toBe(true);
    leader.postMessage({ type: 'pulled', unfetched: [] });
    await flush();
    expect(s.sync.useSync.getState()).toMatchObject({ pulled: true, pullFailed: false });
  });

  // Review PR #70 round 4: a trip the server listed but whose fetch failed is not gone.
  it('a trip whose fetch failed is recorded as unfetched, also for other tabs', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    const api = (await import('../lib/api')).api;
    vi.mocked(api.listTrips).mockResolvedValueOnce({
      trips: [{ id: 't2', name: 'x', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' }],
    } as Awaited<ReturnType<typeof api.listTrips>>);
    vi.mocked(api.getTrip).mockRejectedValueOnce(new Error('503'));
    const heard: unknown[] = [];
    const tab = otherTab();
    tab.onmessage = (e) => heard.push(e.data);
    s.sync.startSync();
    await flush();
    expect(s.sync.useSync.getState()).toMatchObject({ pulled: true, unfetched: ['t2'] });
    expect(heard).toContainEqual({ type: 'pulled', unfetched: ['t2'] });
  });

  // Review PR #70 round 4: "pulled" must not reach a follower before the trips do.
  it('a follower reads the stored trips before it says the pull is done', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      onLine: true,
      locks: followerLocks,
    });
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    s.sync.startSync();
    await flush();
    // What the leader stored — this tab has not read it yet.
    const idb = await import('idb-keyval');
    await idb.set(
      'travel-planner:trips:u1',
      JSON.stringify({ state: { trips: [localTrip('t9')] }, version: 1 }),
    );
    const seen: string[][] = [];
    const unsub = s.sync.useSync.subscribe((st, prev) => {
      if (st.pulled && !prev.pulled) seen.push(s.useTrips.getState().trips.map((t) => t.id));
    });
    otherTab().postMessage({ type: 'pulled', unfetched: ['t3'] });
    await flush();
    unsub();
    expect(seen).toEqual([['t9']]);
    expect(s.sync.useSync.getState().unfetched).toEqual(['t3']);
  });

  // Review PR #75: 426 means "update the app", not a sync error.
  it('a 426 on the pull asks to update without counting as a sync error', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    const { api, ApiError } = await import('../lib/api');
    vi.mocked(api.listTrips).mockRejectedValueOnce(new ApiError(426, 'upgrade'));
    s.sync.startSync();
    await flush();
    expect(s.sync.useSync.getState()).toMatchObject({
      mustUpdate: true,
      lastError: false,
      // Still told, so a trip page that waits for this pull stops waiting.
      pullFailed: true,
    });
  });

  // Review PR #75: only the leader syncs, so "update the app" is told to the other tabs.
  it('a 426 is not told to other tabs: the outdated leader steps down and keeps its own flag', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    const { api, ApiError } = await import('../lib/api');
    vi.mocked(api.listTrips).mockRejectedValueOnce(new ApiError(426, 'upgrade'));
    const heard: unknown[] = [];
    const tab = otherTab();
    tab.onmessage = (e) => heard.push(e.data);
    s.sync.startSync();
    await flush();
    expect(s.sync.useSync.getState().mustUpdate).toBe(true);
    expect(heard).not.toContainEqual({ type: 'mustUpdate' });
    heard.length = 0;
    tab.postMessage({ type: 'ask' });
    await flush();
    expect(heard).not.toContainEqual({ type: 'mustUpdate' });
  });

  it('a follower tab asks to update when the leader is told so', async () => {
    vi.stubGlobal('navigator', { ...navigator, onLine: true, locks: followerLocks });
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    s.sync.startSync();
    otherTab().postMessage({ type: 'mustUpdate' });
    await flush();
    expect(s.sync.useSync.getState().mustUpdate).toBe(true);
  });

  // Review PR #70: a follower never sees the leader's lastError — the failure is told.
  it('a failed first pull is told to other tabs, also to one that asks later', async () => {
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    const api = (await import('../lib/api')).api;
    vi.mocked(api.listTrips).mockRejectedValueOnce(new Error('500'));
    const heard: unknown[] = [];
    const tab = otherTab();
    tab.onmessage = (e) => heard.push(e.data);
    s.sync.startSync();
    await flush();
    expect(s.sync.useSync.getState().pullFailed).toBe(true);
    expect(heard).toContainEqual({ type: 'pullFailed' });
    heard.length = 0;
    tab.postMessage({ type: 'ask' });
    await flush();
    expect(heard).toEqual([{ type: 'pullFailed' }]);
    window.dispatchEvent(new Event('online')); // retried, now fine
    await flush();
    expect(s.sync.useSync.getState()).toMatchObject({ pulled: true, pullFailed: false });
  });

  it('another account logging in without a reload moves to ITS tabs’ channel', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      onLine: true,
      locks: followerLocks, // follower: never the leader
    });
    const s = await loadStores();
    reset = s.sync._resetSyncForTests;
    s.useTrips.setState({ trips: [], hydrated: true });
    s.useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'alice' } });
    s.sync.startSync();
    // log out, then B logs in on this same page
    s.useAuth.setState({ status: 'guest', user: null });
    localStorage.setItem('travel-planner:uid', 'u2');
    s.useAuth.setState({ status: 'authed', user: { id: 'u2', username: 'bob' } });
    const leaderB = new BroadcastChannel('travel-planner:sync-pull:u2');
    others.push(leaderB);
    leaderB.postMessage({ type: 'pull', on: true });
    await flush();
    expect(s.sync.useSync.getState().pulling).toBe(true);
  });
});
