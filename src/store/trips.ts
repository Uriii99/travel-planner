import { del, get, set } from 'idb-keyval';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { cachedUserId, localDataWiped, storageKey } from '../lib/userKey';
import type { Trip } from '../types/trip';
import { reconcileTabs, type TabConflict } from './tabMerge';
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

/** Persist's payload shape: `{ state: { trips }, version }`. */
const STORE_VERSION = 1;
const parseTrips = (raw: string | null | undefined): Trip[] | null => {
  if (!raw) return null;
  try {
    const trips = (JSON.parse(raw) as { state?: { trips?: unknown } }).state?.trips;
    return Array.isArray(trips) ? (trips as Trip[]) : null;
  } catch {
    return null;
  }
};
const serialize = (trips: Trip[]) => JSON.stringify({ state: { trips }, version: STORE_VERSION });

/**
 * What THIS tab last read from or wrote to storage: the common base for the three-way
 * comparison with another tab's write (issue #43, see tabMerge.ts).
 */
let base: Trip[] = [];
/**
 * Last payload persist handed us. Persist also writes back after hydrating (setting the
 * `hydrated` flag goes through setState); skipping identical writes avoids a needless
 * write and keeps two tabs from bouncing "saved" messages back and forth forever.
 */
let lastValue: string | null = null;

/** Another tab wiped this account's data: never write again in this page's lifetime. */
let wiped = false;
const reloadPage = () => {
  try {
    window.location.reload();
  } catch {
    // jsdom: no navigation
  }
};

/** One read-reconcile-write at a time in this tab… */
let queue: Promise<void> = Promise.resolve();
/** …and across tabs (Web Locks), so two tabs never interleave their read and write. */
const exclusive = (job: () => Promise<void>): Promise<void> => {
  const run = () =>
    typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request(`${STORE_NAME}:write`, job)
      : job();
  queue = queue.then(run, run);
  return queue;
};

/**
 * Issue #43: bring this tab and storage together without losing either side. Reads what
 * is stored now, reconciles it per trip with this tab's trips against `base`, writes the
 * merge back (only if it changed) and shows it here. Two tabs editing the SAME trip
 * become a tab conflict the user resolves instead of a silent overwrite.
 */
function syncWithStorage(): Promise<void> {
  return exclusive(async () => {
    if (wiped) return;
    if (localDataWiped()) {
      wiped = true;
      reloadPage();
      return;
    }
    const ours = useTrips.getState().trips;
    let raw: string | undefined;
    try {
      raw = await get<string>(STORE_NAME);
    } catch {
      useTrips.setState({ storageError: true });
      return;
    }
    if (raw === undefined && base.length > 0) {
      // The key held this tab's trips and is now gone: another tab of this account wiped
      // the device ("Thoát và xóa dữ liệu" / "Xóa tài khoản"). Writing our in-memory copy
      // back would resurrect the deleted data — stop writing and follow the other tab.
      wiped = true;
      reloadPage();
      return;
    }
    const theirs = parseTrips(raw) ?? base;
    const r = reconcileTabs(base, theirs, ours, useTrips.getState().tabConflicts);
    const stored = serialize(r.stored);
    if (stored !== serialize(theirs) || raw === undefined) {
      try {
        await set(STORE_NAME, stored);
        channel?.postMessage('saved');
      } catch {
        // ROOT CAUSE of the old test-harness RangeError (review phase-3 misc): the error
        // notification must not trigger another write of the same value. It does not —
        // lastValue already equals the payload, so the echo write returns early. A failed
        // write is not retried; the NEXT edit writes anyway, so nothing is lost by that.
        // Base stays what storage really holds: moving it to the unsaved merge made the
        // next reconcile read the old stored data as "the other tab's edit" and quietly
        // undo this tab's change (code review PR #46).
        base = theirs;
        useTrips.setState({ storageError: true });
        return;
      }
    }
    base = r.stored;
    applyShown(ours, r.shown, r.conflicts);
    if (useTrips.getState().storageError) useTrips.setState({ storageError: false });
  });
}

/**
 * Show the reconciled list. Only trips the user did not touch while storage was being
 * read are replaced (a trip edited meanwhile keeps the edit; the next write reconciles it).
 */
function applyShown(ours: Trip[], shown: Trip[], conflicts: TabConflict[]) {
  const before = new Map(ours.map((t) => [t.id, t]));
  const next = new Map(shown.map((t) => [t.id, t]));
  useTrips.setState((s) => {
    let changed = false;
    const trips: Trip[] = [];
    for (const t of s.trips) {
      if (before.get(t.id) !== t)
        trips.push(t); // new or edited meanwhile: keep
      else if (next.has(t.id)) {
        const n = next.get(t.id)!;
        if (n !== t) changed = true;
        trips.push(n);
      } else changed = true; // deleted in the other tab
    }
    const present = new Set(trips.map((t) => t.id));
    for (const t of shown)
      if (!present.has(t.id) && !before.has(t.id)) {
        trips.push(t); // created in the other tab
        changed = true;
      }
    const same =
      s.tabConflicts.length === conflicts.length &&
      s.tabConflicts.every(
        (c, i) =>
          c.id === conflicts[i]!.id &&
          c.mine === conflicts[i]!.mine &&
          JSON.stringify(c.theirs) === JSON.stringify(conflicts[i]!.theirs),
      );
    if (!changed && same) return s;
    return { ...(changed ? { trips } : {}), ...(same ? {} : { tabConflicts: conflicts }) };
  });
}

const idbStorage: StateStorage = {
  getItem: async (name) => {
    const raw = (await get<string>(name)) ?? null;
    base = parseTrips(raw) ?? [];
    lastValue = raw;
    return raw;
  },
  setItem: (name, value) => {
    if (value === lastValue || name !== STORE_NAME) return;
    lastValue = value;
    return syncWithStorage();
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
  /** Issue #43: trips edited in two tabs at once, waiting for the user to choose. */
  tabConflicts: TabConflict[];
  /** Keep this tab's version ('mine') or the other tab's ('theirs'). */
  resolveTabConflict: (id: string, choice: 'mine' | 'theirs') => void;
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
      tabConflicts: [],
      resolveTabConflict: (id, choice) => {
        setState((s) => {
          const c = s.tabConflicts.find((x) => x.id === id);
          if (!c) return s;
          // A fresh object either way: the sync's watcher sees a change and pushes the
          // choice (pushing was held back while the conflict was open).
          // 'mine' = what this tab shows NOW: c.mine is a snapshot from the last reconcile
          // and misses an edit made since (code review PR #46).
          const chosen = choice === 'mine' ? (s.trips.find((t) => t.id === id) ?? null) : c.theirs;
          // Keeping this tab's side: put it on the other side's version — the other tab may
          // have pushed meanwhile, and pushing on the old version would only raise a
          // second, server-side conflict (code review PR #46).
          const pick =
            chosen &&
            (choice === 'mine' && c.theirs
              ? { ...chosen, version: c.theirs.version, updatedAt: c.theirs.updatedAt }
              : { ...chosen });
          const at = s.trips.findIndex((t) => t.id === id);
          const trips = !pick
            ? s.trips.filter((t) => t.id !== id)
            : at < 0
              ? [...s.trips, pick]
              : s.trips.map((t) => (t.id === id ? pick : t));
          return { tabConflicts: s.tabConflicts.filter((x) => x.id !== id), trips };
        });
        // 'mine' may serialize exactly as before (this tab already showed it) — write anyway.
        void syncWithStorage();
      },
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
  base = trips as Trip[]; // identical content is already stored
  useTrips.setState({ trips: trips as Trip[] });
  await del(LEGACY_STORE_NAME).catch(() => {});
}

/** Another tab saved: reconcile with it (issue #43) instead of replacing this tab's data. */
channel?.addEventListener('message', () => void syncWithStorage());
/** Another tab wiped this account's data: leave at once instead of at the next write. */
if (typeof window !== 'undefined')
  window.addEventListener('storage', () => {
    if (!wiped && localDataWiped()) {
      wiped = true;
      reloadPage();
    }
  });

export const useTrip = (id: string) => useTrips((s) => s.trips.find((t) => t.id === id));

/** Resolves once every storage write queued so far in this tab has landed (or failed). */
export const tripsSaved = (): Promise<void> => queue.catch(() => {});

/** Read storage now (another tab's writes included) and show it here. */
export const syncTripsFromStorage = (): Promise<void> => syncWithStorage();
