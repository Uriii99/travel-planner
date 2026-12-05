import { describe, expect, it } from 'vitest';
import type { Trip } from '../types/trip';
import {
  cleanMeta,
  indicatorFor,
  newTripMeta,
  onConflict,
  onLocalDelete,
  onLocalEdit,
  onPushOk,
  onServerCopy,
  putBody,
  pushOrder,
  reconcilePull,
  resolveConflict,
} from './syncLogic';

const trip = (version: number): Trip => ({
  id: 't1',
  name: 'X',
  startDate: '2026-12-18',
  endDate: '2026-12-20',
  days: [],
  bookings: [],
  expenses: [],
  checklist: [],
  version,
  updatedAt: '2026-11-28T00:00:00.000Z',
});

describe('putBody', () => {
  it('re-bases the trip onto the synced version, never below 1', () => {
    expect(putBody(trip(7), cleanMeta(3)).version).toBe(3);
    expect(putBody(trip(1), newTripMeta()).version).toBe(1);
  });
});

describe('edit/delete lifecycle', () => {
  it('edit marks dirty but keeps a standing conflict (only explicit resolution clears it)', () => {
    const m = onLocalEdit({ ...cleanMeta(2), conflict: true });
    expect(m).toMatchObject({ dirty: true, conflict: true, syncedVersion: 2 });
  });

  it('push-ok resets everything to the confirmed version', () => {
    const m = onPushOk({ ...cleanMeta(2), dirty: true }, 3);
    expect(m).toEqual({ syncedVersion: 3, dirty: false, pendingDelete: false, conflict: false });
  });

  it('delete of a never-uploaded trip needs no server roundtrip', () => {
    expect(onLocalDelete(newTripMeta()).pendingDelete).toBe(false);
  });

  it('delete of an uploaded trip is queued', () => {
    expect(onLocalDelete(cleanMeta(4))).toMatchObject({ pendingDelete: true, dirty: false });
  });

  it('conflict keeps dirty work untouched and flags the conflict', () => {
    const m = onConflict({ ...cleanMeta(2), dirty: true });
    expect(m).toMatchObject({ conflict: true, dirty: true });
  });
});

describe('resolveConflict', () => {
  it("'mine' re-bases onto the server version and stays dirty for the re-push", () => {
    const m = resolveConflict({ ...cleanMeta(2), dirty: true, conflict: true }, 'mine', 5);
    expect(m).toEqual({ syncedVersion: 5, dirty: true, pendingDelete: false, conflict: false });
  });

  it("'theirs' drops local edits and takes the server version", () => {
    const m = resolveConflict({ ...cleanMeta(2), dirty: true, conflict: true }, 'theirs', 5);
    expect(m).toEqual({ syncedVersion: 5, dirty: false, pendingDelete: false, conflict: false });
  });
});

describe('onServerCopy', () => {
  it('updates the synced version when clean', () => {
    expect(onServerCopy(cleanMeta(2), 4).syncedVersion).toBe(4);
  });

  it('never overwrites unpushed work', () => {
    const dirty = { ...cleanMeta(2), dirty: true };
    expect(onServerCopy(dirty, 4).syncedVersion).toBe(2);
    const deleting = { ...cleanMeta(2), pendingDelete: true };
    expect(onServerCopy(deleting, 4).syncedVersion).toBe(2);
  });
});

describe('pushOrder', () => {
  it('sorts edits before deletes', () => {
    const edit = { pendingDelete: false };
    const del = { pendingDelete: true };
    expect([del, edit].sort(pushOrder)).toEqual([edit, del]);
  });
});

describe('indicatorFor', () => {
  const base = {
    online: true,
    saving: false,
    anyDirty: false,
    anyConflict: false,
    lastError: false,
  };
  it('prioritises conflict over everything', () => {
    expect(indicatorFor({ ...base, anyConflict: true, online: false, anyDirty: true })).toBe(
      'conflict',
    );
  });
  it('offline with dirty work shows offline; offline clean shows saved', () => {
    expect(indicatorFor({ ...base, online: false, anyDirty: true })).toBe('offline');
    expect(indicatorFor({ ...base, online: false })).toBe('saved');
  });
  it('saving beats error beats dirty', () => {
    expect(indicatorFor({ ...base, saving: true, anyDirty: true })).toBe('saving');
    expect(indicatorFor({ ...base, lastError: true, anyDirty: true })).toBe('error');
    expect(indicatorFor({ ...base, anyDirty: true })).toBe('syncing');
    expect(indicatorFor(base)).toBe('saved');
  });
});

describe('reconcilePull', () => {
  const clean = (v: number) => ({
    syncedVersion: v,
    dirty: false,
    pendingDelete: false,
    conflict: false,
  });
  it('fetches server trips missing locally', () => {
    expect(reconcilePull([], {}, [{ id: 'a', version: 3 }])).toEqual([{ type: 'fetch', id: 'a' }]);
  });
  it('fetches when the server is newer and local is clean', () => {
    expect(
      reconcilePull([{ id: 'a', version: 2 }], { a: clean(2) }, [{ id: 'a', version: 5 }]),
    ).toEqual([{ type: 'fetch', id: 'a' }]);
  });
  it('never touches dirty or never-uploaded local trips', () => {
    const meta = {
      a: { ...clean(2), dirty: true },
      b: undefined, // legacy pre-sync trip: no meta at all
    };
    expect(
      reconcilePull(
        [
          { id: 'a', version: 2 },
          { id: 'b', version: 1 },
        ],
        meta,
        [{ id: 'a', version: 9 }],
      ),
    ).toEqual([]);
  });
  it('removes locally only trips the server knew and that are clean', () => {
    const meta = { a: clean(3), b: { ...clean(3), pendingDelete: true } };
    expect(
      reconcilePull(
        [
          { id: 'a', version: 3 },
          { id: 'b', version: 3 },
        ],
        meta,
        [],
      ),
    ).toEqual([{ type: 'remove-local', id: 'a' }]);
  });
  it('does nothing when everything is in sync', () => {
    expect(
      reconcilePull([{ id: 'a', version: 2 }], { a: clean(2) }, [{ id: 'a', version: 2 }]),
    ).toEqual([]);
  });

  it('an edit to a trip that is in the store clears pendingDelete (review PR #46)', () => {
    const m = onLocalEdit({ ...cleanMeta(2), pendingDelete: true });
    expect(m).toMatchObject({ dirty: true, pendingDelete: false });
  });
});
