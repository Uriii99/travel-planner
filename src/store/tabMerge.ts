import type { Trip } from '../types/trip';

/**
 * Issue #43 — two tabs of the same browser share one IndexedDB key. A tab that writes
 * after another tab's write (or reloads it while holding its own unsaved edit) used to
 * replace the whole list, silently dropping the other tab's edit.
 *
 * Three-way comparison per trip, against what THIS tab last read or wrote (`base`):
 * - only one side changed it → take that side (merged, nothing lost);
 * - both changed it the same way → fine;
 * - both changed it differently → a conflict: storage keeps the other tab's version,
 *   this tab keeps showing its own edit, and the user chooses (TabConflict).
 * Trips already in conflict stay in conflict until resolved, whatever else happens.
 */
export type TabConflict = {
  id: string;
  /** This tab's version; null = this tab deleted the trip. */
  mine: Trip | null;
  /** The other tab's version (what is stored); null = it deleted the trip there. */
  theirs: Trip | null;
};

export type Reconciled = {
  /** What goes to IndexedDB (shared with the other tabs). */
  stored: Trip[];
  /** What this tab shows (its own edits kept for trips in conflict). */
  shown: Trip[];
  conflicts: TabConflict[];
};

const same = (a: Trip | undefined, b: Trip | undefined) =>
  a === b || (a !== undefined && b !== undefined && JSON.stringify(a) === JSON.stringify(b));

/** a and b differ only in the server bookkeeping the sync writes back after a push. */
const syncStampOnly = (a: Trip, b: Trip) =>
  same({ ...a, version: 0, updatedAt: '' }, { ...b, version: 0, updatedAt: '' });

export function reconcileTabs(
  base: Trip[],
  theirs: Trip[],
  ours: Trip[],
  pending: readonly TabConflict[] = [],
): Reconciled {
  const b = new Map(base.map((t) => [t.id, t]));
  const t = new Map(theirs.map((x) => [x.id, x]));
  const o = new Map(ours.map((x) => [x.id, x]));
  const open = new Map(pending.map((c) => [c.id, c]));
  // This tab's order first, then trips only the other tab has.
  const ids = [...new Set([...ours.map((x) => x.id), ...theirs.map((x) => x.id), ...open.keys()])];

  const stored: Trip[] = [];
  const shown: Trip[] = [];
  const conflicts: TabConflict[] = [];
  for (const id of ids) {
    const bt = b.get(id);
    const tt = t.get(id);
    const ot = o.get(id);
    const keep = (s: Trip | undefined, v: Trip | undefined) => {
      if (s) stored.push(s);
      if (v) shown.push(v);
    };
    if (open.has(id) && !same(ot, tt)) {
      // Unresolved: storage keeps the other tab's version, this tab keeps its own.
      conflicts.push({ id, mine: ot ?? null, theirs: tt ?? null });
      keep(tt, ot);
      continue;
    }
    // (An open conflict whose two sides have meanwhile become the same — e.g. both tabs
    // deleted the trip — is settled: it falls through and is dropped, never an empty banner.)
    const oursChanged = !same(ot, bt);
    const theirsChanged = !same(tt, bt);
    if (oursChanged && theirsChanged && ot && tt && bt && syncStampOnly(ot, bt)) {
      // This (leader) tab only stamped the server version after a push while the other
      // tab edited: keep the edit on the new base version — the sync pushes it next.
      const merged = { ...tt, version: ot.version, updatedAt: ot.updatedAt };
      keep(merged, merged);
      continue;
    }
    if (oursChanged && theirsChanged && ot && tt && bt && syncStampOnly(tt, bt)) {
      // The mirror case, seen from a non-leader tab: the leader only stamped the server
      // version while this tab edited — keep the edit on the new version, no conflict.
      const merged = { ...ot, version: tt.version, updatedAt: tt.updatedAt };
      keep(merged, merged);
      continue;
    }
    // Same content as this tab → keep this tab's object: a new reference would look like
    // an edit to the sync's watcher and be pushed again for nothing.
    if (!oursChanged) keep(same(tt, ot) ? ot : tt, same(tt, ot) ? ot : tt);
    else if (!theirsChanged || same(ot, tt)) keep(ot, ot);
    else {
      conflicts.push({ id, mine: ot ?? null, theirs: tt ?? null });
      keep(tt, ot);
    }
  }
  return { stored, shown, conflicts };
}
