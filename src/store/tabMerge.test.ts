import { describe, expect, it } from 'vitest';
import type { Trip } from '../types/trip';
import { addActivity, createTrip, updateTripInfo } from './tripOps';
import { reconcileTabs } from './tabMerge';

/** Issue #43: three-way per-trip reconciliation between two tabs. */
const trip = (name: string): Trip =>
  createTrip({ name, startDate: '2026-12-10', endDate: '2026-12-11' });
const add = (t: Trip, title: string) => addActivity(t, t.days[0]!.id, { title, category: 'sight' });
const titles = (t: Trip | undefined) => t?.days[0]!.activities.map((a) => a.title);

describe('reconcileTabs (issue #43)', () => {
  it('the reported race: both tabs add to the same trip → a conflict, nothing silently lost', () => {
    const base = trip('Phú Quốc');
    const alpha = add(base, 'Alpha'); // the other tab, already stored
    const beta = add(base, 'Beta'); // this tab, about to write
    const r = reconcileTabs([base], [alpha], [beta]);
    expect(r.conflicts).toHaveLength(1);
    expect(titles(r.stored[0])).toEqual(['Alpha']); // storage keeps the other tab's write
    expect(titles(r.shown[0])).toEqual(['Beta']); // this tab still shows its own edit
    expect(titles(r.conflicts[0]!.mine ?? undefined)).toEqual(['Beta']);
    expect(titles(r.conflicts[0]!.theirs ?? undefined)).toEqual(['Alpha']);
  });

  it('edits to DIFFERENT trips merge without a conflict', () => {
    const a = trip('A');
    const b = trip('B');
    const r = reconcileTabs([a, b], [add(a, 'from other tab'), b], [a, add(b, 'from this tab')]);
    expect(r.conflicts).toEqual([]);
    expect(r.stored.map(titles)).toEqual([['from other tab'], ['from this tab']]);
    expect(r.shown).toEqual(r.stored);
  });

  it('only the other tab changed → take it (the old reload behaviour)', () => {
    const a = trip('A');
    const theirs = updateTripInfo(a, { name: 'A2', startDate: a.startDate, endDate: a.endDate });
    const r = reconcileTabs([a], [theirs], [a]);
    expect(r.conflicts).toEqual([]);
    expect(r.shown[0]!.name).toBe('A2');
  });

  it('trips created in either tab are kept; identical edits are not a conflict', () => {
    const a = trip('A');
    const mineNew = trip('Mới ở tab này');
    const theirsNew = trip('Mới ở tab kia');
    const same = add(a, 'X');
    const r = reconcileTabs([a], [same, theirsNew], [same, mineNew]);
    expect(r.conflicts).toEqual([]);
    expect(r.stored.map((t) => t.name).sort()).toEqual(['A', 'Mới ở tab kia', 'Mới ở tab này']);
  });

  it('deleted here while edited there → a conflict (mine = null), not a silent delete', () => {
    const a = trip('A');
    const r = reconcileTabs([a], [add(a, 'edited there')], []);
    expect(r.conflicts).toEqual([{ id: a.id, mine: null, theirs: expect.any(Object) }]);
    expect(r.stored).toHaveLength(1);
    expect(r.shown).toHaveLength(0);
  });

  it('an open conflict stays open across later writes; storage keeps the other version', () => {
    const base = trip('A');
    const alpha = add(base, 'Alpha');
    const first = reconcileTabs([base], [alpha], [add(base, 'Beta')]);
    // This tab keeps editing the conflicted trip; storage has not changed meanwhile.
    const more = add(first.shown[0]!, 'Gamma');
    const r = reconcileTabs(first.stored, first.stored, [more], first.conflicts);
    expect(r.conflicts).toHaveLength(1);
    expect(titles(r.stored[0])).toEqual(['Alpha']);
    expect(titles(r.shown[0])).toEqual(['Beta', 'Gamma']);
  });

  it('non-leader tab: the leader only stamped the server version → keep the edit, no conflict (review PR #46)', () => {
    const base = { ...trip('A'), version: 4 };
    const stamped = { ...base, version: 5, updatedAt: '2026-12-05T10:00:00Z' }; // leader, after a push
    const edited = add(base, 'typing on'); // this tab
    const r = reconcileTabs([base], [stamped], [edited]);
    expect(r.conflicts).toEqual([]);
    expect(titles(r.stored[0])).toEqual(['typing on']);
    expect(r.stored[0]!.version).toBe(5);
    expect(r.stored[0]!.updatedAt).toBe('2026-12-05T10:00:00Z');
  });

  it('an open conflict whose sides became the same (both deleted) is dropped, not an empty banner', () => {
    const a = trip('A');
    const open = [{ id: a.id, mine: add(a, 'x'), theirs: null }];
    const r = reconcileTabs([], [], [], open);
    expect(r.conflicts).toEqual([]);
    expect(r.stored).toEqual([]);
  });
});
