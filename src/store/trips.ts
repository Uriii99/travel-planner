import { del, get, set } from 'idb-keyval';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { Trip } from '../types/trip';
import { createTrip, type TripInput } from './tripOps';

const idbStorage: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: (name, value) => set(name, value),
  removeItem: (name) => del(name),
};

type TripsState = {
  trips: Trip[];
  hydrated: boolean;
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
      name: 'travel-planner:trips',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({ trips: s.trips }),
      onRehydrateStorage: () => () => useTrips.setState({ hydrated: true }),
    },
  ),
);

export const useTrip = (id: string) => useTrips((s) => s.trips.find((t) => t.id === id));
