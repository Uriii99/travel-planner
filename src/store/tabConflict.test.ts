// @vitest-environment jsdom
/**
 * Issue #43: two tabs = two copies of the trips store sharing one IndexedDB key and a
 * BroadcastChannel. Edits to the same trip at the same time must never be silently lost.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../types/trip';

const mem = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => mem.get(key)),
  set: vi.fn(async (key: string, value: unknown) => void mem.set(key, value)),
  del: vi.fn(async (key: string) => void mem.delete(key)),
}));

// Browsers share Web Locks across tabs; jsdom has none — a minimal FIFO stand-in.
const held = new Map<string, Promise<unknown>>();
Object.defineProperty(navigator, 'locks', {
  configurable: true,
  value: {
    request: (name: string, job: () => Promise<unknown>) => {
      const run = (held.get(name) ?? Promise.resolve()).then(job, job);
      held.set(
        name,
        run.catch(() => {}),
      );
      return run;
    },
  },
});

const KEY = 'travel-planner:trips:u1';
const settle = () => new Promise((r) => setTimeout(r, 60));
const stored = () =>
  (JSON.parse(mem.get(KEY) as string) as { state: { trips: Trip[] } }).state.trips;
const titles = (t: Trip | undefined) => t?.days[0]!.activities.map((a) => a.title);

type Tab = Awaited<ReturnType<typeof openTab>>;
async function openTab() {
  vi.resetModules();
  const [{ useTrips }, ops] = await Promise.all([import('./trips'), import('./tripOps')]);
  await vi.waitFor(() => expect(useTrips.getState().hydrated).toBe(true));
  const add = (id: string, title: string) =>
    useTrips
      .getState()
      .updateTrip(id, (t) => ops.addActivity(t, t.days[0]!.id, { title, category: 'sight' }));
  return { useTrips, ops, add };
}

let tabs: Tab[] = [];
beforeEach(async () => {
  mem.clear();
  localStorage.clear();
  localStorage.setItem('travel-planner:uid', 'u1');
  const { createTrip } = await import('./tripOps');
  const seed = [
    createTrip({ name: 'Phú Quốc', startDate: '2026-12-10', endDate: '2026-12-11' }),
    createTrip({ name: 'Huế', startDate: '2026-12-20', endDate: '2026-12-21' }),
  ];
  mem.set(KEY, JSON.stringify({ state: { trips: seed }, version: 1 }));
  tabs = [await openTab(), await openTab()];
});
afterEach(async () => {
  await settle();
});

describe('two tabs editing at once (issue #43)', () => {
  it('the reported race: both add to the same trip → conflict banner state, nothing lost', async () => {
    const [a, b] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    a.add(id, 'Alpha');
    b.add(id, 'Beta'); // before tab A's "saved" reaches it
    await settle();

    // Storage keeps the first write; the second tab keeps its own edit AND is told.
    expect(titles(stored()[0])).toEqual(['Alpha']);
    const conflicted = [a, b].find((t) => t.useTrips.getState().tabConflicts.length > 0)!;
    expect(conflicted).toBe(b);
    expect(titles(b.useTrips.getState().trips[0])).toEqual(['Beta']);
    expect(titles(b.useTrips.getState().tabConflicts[0]!.theirs!)).toEqual(['Alpha']);
    expect(a.useTrips.getState().tabConflicts).toEqual([]);

    // The user keeps tab B's version → stored, and tab A follows.
    b.useTrips.getState().resolveTabConflict(id, 'mine');
    await settle();
    expect(b.useTrips.getState().tabConflicts).toEqual([]);
    expect(titles(stored()[0])).toEqual(['Beta']);
    expect(titles(a.useTrips.getState().trips[0])).toEqual(['Beta']);
  });

  it('"Dùng bản tab kia" takes the other tab’s version everywhere', async () => {
    const [a, b] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    a.add(id, 'Alpha');
    b.add(id, 'Beta');
    await settle();
    b.useTrips.getState().resolveTabConflict(id, 'theirs');
    await settle();
    expect(titles(b.useTrips.getState().trips[0])).toEqual(['Alpha']);
    expect(titles(stored()[0])).toEqual(['Alpha']);
  });

  it('edits to DIFFERENT trips at the same time both survive, no conflict', async () => {
    const [a, b] = tabs as [Tab, Tab];
    const [t1, t2] = a.useTrips.getState().trips.map((t) => t.id) as [string, string];
    a.add(t1, 'Ở tab A');
    b.add(t2, 'Ở tab B');
    await settle();
    for (const tab of [a, b]) {
      expect(tab.useTrips.getState().tabConflicts).toEqual([]);
      expect(tab.useTrips.getState().trips.map(titles)).toEqual([['Ở tab A'], ['Ở tab B']]);
    }
    expect(stored().map(titles)).toEqual([['Ở tab A'], ['Ở tab B']]);
  });

  it('one tab at a time: the other tab simply follows (no conflict)', async () => {
    const [a, b] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    a.add(id, 'Một');
    await settle();
    b.add(id, 'Hai');
    await settle();
    expect(titles(a.useTrips.getState().trips[0])).toEqual(['Một', 'Hai']);
    expect(a.useTrips.getState().tabConflicts).toEqual([]);
    expect(b.useTrips.getState().tabConflicts).toEqual([]);
  });

  it('a failed IndexedDB write does not quietly undo the edit later (review PR #46)', async () => {
    const [a] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    const idb = await import('idb-keyval');
    vi.mocked(idb.set).mockRejectedValueOnce(new Error('QuotaExceededError'));
    a.add(id, 'Giữ lại');
    await settle();
    expect(a.useTrips.getState().storageError).toBe(true);
    // The next write (any edit) must carry the earlier edit too — not restore the old copy.
    a.add(id, 'Thêm nữa');
    await settle();
    expect(titles(a.useTrips.getState().trips[0])).toEqual(['Giữ lại', 'Thêm nữa']);
    expect(titles(stored()[0])).toEqual(['Giữ lại', 'Thêm nữa']);
  });

  it('data wiped by another tab is never written back (review PR #46)', async () => {
    const [a] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    mem.delete(KEY); // "Xóa tài khoản" / "Thoát và xóa dữ liệu" in the other tab
    a.add(id, 'Sau khi xóa');
    await settle();
    expect(mem.has(KEY)).toBe(false);
  });

  it('"Giữ bản ở tab này" goes up on the other side’s version — no second, server conflict', async () => {
    const [a, b] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    a.add(id, 'Alpha');
    b.add(id, 'Beta');
    await settle();
    // Tab A (leader) pushed meanwhile: the stored copy now carries the server's version 7.
    a.useTrips.getState().updateTrip(id, (t) => ({ ...t, version: 7 }));
    await settle();
    expect(b.useTrips.getState().tabConflicts[0]!.theirs!.version).toBe(7);
    b.useTrips.getState().resolveTabConflict(id, 'mine');
    await settle();
    expect(titles(stored()[0])).toEqual(['Beta']);
    expect(stored()[0]!.version).toBe(7);
  });

  it('"Giữ bản ở tab này" keeps what this tab shows NOW, not the conflict snapshot', async () => {
    const [a, b] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    a.add(id, 'Alpha');
    b.add(id, 'Beta');
    await settle();
    b.add(id, 'Gamma'); // edited again…
    b.useTrips.getState().resolveTabConflict(id, 'mine'); // …and chosen before any re-check
    await settle();
    expect(titles(b.useTrips.getState().trips[0])).toEqual(['Beta', 'Gamma']);
    expect(titles(stored()[0])).toEqual(['Beta', 'Gamma']);
  });

  it('a wipe marked by another tab stops every write of this account (review PR #46)', async () => {
    const [a] = tabs as [Tab, Tab];
    const id = a.useTrips.getState().trips[0]!.id;
    const before = mem.get(KEY);
    localStorage.setItem('travel-planner:wiped:u1', '1'); // set FIRST by the wiping tab
    a.add(id, 'Không được ghi');
    await settle();
    expect(mem.get(KEY)).toBe(before);
  });
});
