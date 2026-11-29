import { del, get, set } from 'idb-keyval';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { cachedUserId, storageKey } from '../lib/userKey';
import type { Trip } from '../types/trip';
import { createTrip, type TripInput } from './tripOps';

/**
 * Namespaced per user (see lib/userKey.ts): two accounts on one browser never share
 * local data. Fixed at page load — auth transitions reload the page.
 */
const STORE_NAME = storageKey('travel-planner:trips');
/** Pre-multi-user key: data there is adopted once by the first user who signs in. */
const LEGACY_STORE_NAME = 'travel-planner:trips';

/** Tells other open tabs that the stored trips changed, so they reload instead of overwriting. */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(STORE_NAME);

/**
 * Last value read or written. Persist also writes back after hydrating (setting the
 * `hydrated` flag goes through setState); skipping identical writes avoids a needless
 * write and keeps two tabs from bouncing "saved" messages back and forth forever.
 */
let lastValue: string | null = null;
/** Counts this tab's writes, so a reload started before a local edit can be discarded. */
let localWrites = 0;

const idbStorage: StateStorage = {
  getItem: async (name) => {
    lastValue = (await get<string>(name)) ?? null;
    return lastValue;
  },
  setItem: async (name, value) => {
    if (value === lastValue) return;
    lastValue = value;
    localWrites++;
    try {
      await set(name, value);
      channel?.postMessage('saved');
      if (useTrips.getState().storageError) useTrips.setState({ storageError: false });
    } catch {
      // ROOT CAUSE of the test-harness RangeError/worker crash (review phase-3 misc):
      // restoring lastValue here made the error-notification setState re-enter setItem
      // with the same value — fail → notify → rewrite → fail → … RangeError synchronously,
      // or a never-draining microtask loop when deferred. Keeping lastValue means the
      // notify-write compares equal and returns early — no loop either way. A failed
      // write is not retried, but the NEXT edit serializes differently and writes anyway,
      // so nothing is actually lost by skipping the retry.
      useTrips.setState({ storageError: true });
    }
  },
  removeItem: (name) => del(name),
};

type TripsState = {
  trips: Trip[];
  hydrated: boolean;
  /** IndexedDB could not be read or written: changes will not survive a reload. */
  storageError: boolean;
  addTrip: (input: TripInput) => Trip;
  /** Insert a fully-built trip (duplicate / JSON import) — syncs as a new trip. */
  insertTrip: (trip: Trip) => void;
  /** Apply a pure update (see tripOps) to one trip. */
  updateTrip: (id: string, fn: (trip: Trip) => Trip) => void;
  deleteTrip: (id: string) => void;
};

export const useTrips = create<TripsState>()(
  persist(
    (setState) => ({
      trips: [],
      hydrated: false,
      storageError: false,
      addTrip: (input) => {
        const trip = createTrip(input);
        setState((s) => ({ trips: [...s.trips, trip] }));
        return trip;
      },
      insertTrip: (trip) => setState((s) => ({ trips: [...s.trips, trip] })),
      updateTrip: (id, fn) =>
        setState((s) => ({ trips: s.trips.map((t) => (t.id === id ? fn(t) : t)) })),
      deleteTrip: (id) => setState((s) => ({ trips: s.trips.filter((t) => t.id !== id) })),
    }),
    {
      name: STORE_NAME,
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({ trips: s.trips }),
      onRehydrateStorage: () => (_state: TripsState | undefined, error: unknown) => {
        useTrips.setState({ hydrated: true, ...(error ? { storageError: true } : {}) });
        void adoptLegacyData();
      },
    },
  ),
);

/**
 * Another tab saved: load its data. If this tab wrote something while the read was in
 * flight, the read is stale and is dropped (the local edit stays on screen and in storage)
 * instead of silently replacing it.
 */
async function reloadFromOtherTab() {
  const started = localWrites;
  const raw = await get<string>(STORE_NAME).catch(() => undefined);
  if (!raw || started !== localWrites) return;
  let trips: unknown;
  try {
    trips = (JSON.parse(raw) as { state?: { trips?: unknown } }).state?.trips;
  } catch {
    return;
  }
  if (!Array.isArray(trips)) return;
  lastValue = raw; // already stored: don't write it back
  useTrips.setState({ trips: trips as Trip[] });
}

/**
 * One-time migration: trips stored under the pre-multi-user key belong to whoever signs
 * in first on this browser. Adopted into their namespace, then the legacy key is removed
 * so a second account can't inherit them too.
 */
async function adoptLegacyData() {
  if (!cachedUserId()) return;
  if (STORE_NAME === LEGACY_STORE_NAME) return;
  if (useTrips.getState().trips.length > 0) return;
  const raw = await get<string>(LEGACY_STORE_NAME).catch(() => undefined);
  if (!raw) return;
  let trips: unknown;
  try {
    trips = (JSON.parse(raw) as { state?: { trips?: unknown } }).state?.trips;
  } catch {
    return;
  }
  if (!Array.isArray(trips) || trips.length === 0) return;
  // Review 1.6: write the legacy payload to the namespaced key FIRST and only then drop
  // the legacy key. The previous version relied on persist echoing the write (which the
  // lastValue fast-path correctly skipped) — a reload before the first server sync lost
  // every phase-1 trip. The string is stored verbatim: same content, no re-serialization.
  try {
    await set(STORE_NAME, raw);
  } catch {
    return; // keep the legacy key in place so the next load retries the adoption
  }
  lastValue = raw; // identical content is already stored: persist may skip its echo write
  useTrips.setState({ trips: trips as Trip[] });
  await del(LEGACY_STORE_NAME).catch(() => {});
}

channel?.addEventListener('message', () => void reloadFromOtherTab());

export const useTrip = (id: string) => useTrips((s) => s.trips.find((t) => t.id === id));
