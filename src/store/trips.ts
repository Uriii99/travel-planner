import { del, get, set } from 'idb-keyval';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { Trip } from '../types/trip';
import { createTrip, type TripInput } from './tripOps';

const STORE_NAME = 'travel-planner:trips';

/** Tells other open tabs that the stored trips changed, so they reload instead of overwriting. */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(STORE_NAME);

/**
 * Last value read or written. Persist also writes back after hydrating (setting the
 * `hydrated` flag goes through setState); skipping identical writes avoids a needless
 * write and keeps two tabs from bouncing "saved" messages back and forth forever.
 */
let lastValue: string | null = null;

const idbStorage: StateStorage = {
  getItem: async (name) => {
    lastValue = (await get<string>(name)) ?? null;
    return lastValue;
  },
  setItem: async (name, value) => {
    if (value === lastValue) return;
    lastValue = value;
    try {
      await set(name, value);
      channel?.postMessage('saved');
    } catch {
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
      updateTrip: (id, fn) =>
        setState((s) => ({ trips: s.trips.map((t) => (t.id === id ? fn(t) : t)) })),
      deleteTrip: (id) => setState((s) => ({ trips: s.trips.filter((t) => t.id !== id) })),
    }),
    {
      name: STORE_NAME,
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({ trips: s.trips }),
      onRehydrateStorage: () => (_state: TripsState | undefined, error: unknown) =>
        useTrips.setState({ hydrated: true, ...(error ? { storageError: true } : {}) }),
    },
  ),
);

channel?.addEventListener('message', () => void useTrips.persist.rehydrate());

export const useTrip = (id: string) => useTrips((s) => s.trips.find((t) => t.id === id));
