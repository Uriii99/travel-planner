import type { Trip } from '../types/trip';

/**
 * Pure sync state machine — no IO, no timers, fully unit-tested. The store feeds it
 * events and applies the returned effects (push/pull/replace) against server and storage.
 *
 * Model: `trip.version` always equals the version the server last confirmed. Local edits
 * never bump it; the dirty flag marks unpushed changes. Pushing sends the trip with
 * `version` set back to `syncedVersion`, which is the optimistic-lock base the server
 * compares against.
 */
export type TripSyncMeta = {
  /** Version the server confirmed for this trip (0 = never uploaded). */
  syncedVersion: number;
  /** Local edits the server has not confirmed yet. */
  dirty: boolean;
  /** Trip deleted locally, delete not yet pushed. */
  pendingDelete: boolean;
  /** A 409 happened: the server copy and the local copy disagree. */
  conflict: boolean;
  /** Server rejected the data itself (400) — retrying unchanged data is pointless. */
  invalid?: boolean;
};

export const cleanMeta = (syncedVersion: number): TripSyncMeta => ({
  syncedVersion,
  dirty: false,
  pendingDelete: false,
  conflict: false,
});

export const newTripMeta = (): TripSyncMeta => ({
  syncedVersion: 0,
  dirty: true,
  pendingDelete: false,
  conflict: false,
});

/** What to send for one dirty trip: the trip re-based onto the synced version. */
export function putBody(trip: Trip, meta: TripSyncMeta): Trip {
  return { ...trip, version: Math.max(meta.syncedVersion, 1) };
}

/**
 * User edited the trip. A standing conflict survives: only the user's explicit mine/theirs
 * choice may clear it — otherwise the banner would flicker off and silently re-409 next push.
 */
export function onLocalEdit(meta: TripSyncMeta): TripSyncMeta {
  // The trip is in the store, so it is not being deleted any more — e.g. a delete undone
  // by "Giữ bản tab kia" (code review PR #46). Left set, the next push sent DELETE.
  return { ...meta, dirty: true, pendingDelete: false };
}

/** User deleted the trip locally. */
export function onLocalDelete(meta: TripSyncMeta): TripSyncMeta {
  // Never uploaded? The server never heard of it, nothing to push.
  if (meta.syncedVersion === 0)
    return { ...meta, dirty: false, pendingDelete: false, conflict: false };
  return { ...meta, pendingDelete: true, dirty: false, conflict: false };
}

/** Server accepted the push. */
export function onPushOk(_meta: TripSyncMeta, version: number): TripSyncMeta {
  return { syncedVersion: version, dirty: false, pendingDelete: false, conflict: false };
}

/** Server answered 409: local copy stays as it is, conflict is flagged for the user. */
export function onConflict(meta: TripSyncMeta): TripSyncMeta {
  return { ...meta, conflict: true };
}

/**
 * Resolve a conflict.
 * - 'mine': re-base the local copy onto the server's version and push again —
 *   the user's edits win, nothing they typed is lost.
 * - 'theirs': discard local edits, take the server copy as-is.
 */
export function resolveConflict(
  _meta: TripSyncMeta,
  strategy: 'mine' | 'theirs',
  serverVersion: number,
): TripSyncMeta {
  if (strategy === 'mine')
    return { syncedVersion: serverVersion, dirty: true, pendingDelete: false, conflict: false };
  return { syncedVersion: serverVersion, dirty: false, pendingDelete: false, conflict: false };
}

/** A fresher copy arrived from the server (pull on open / cross-device). */
export function onServerCopy(meta: TripSyncMeta, serverVersion: number): TripSyncMeta {
  if (meta.dirty || meta.pendingDelete) return meta; // never overwrite unpushed work
  return { ...meta, syncedVersion: serverVersion, conflict: false };
}

/** Queue ordering: deletes go last so edits reach the server before the delete does. */
export function pushOrder<T extends { pendingDelete: boolean }>(a: T, b: T): number {
  return Number(a.pendingDelete) - Number(b.pendingDelete);
}

export type SyncIndicator = 'saved' | 'saving' | 'offline' | 'conflict' | 'error' | 'syncing';

/** The badge text logic, derived only from observable state — easy to test. */
export function indicatorFor(input: {
  online: boolean;
  saving: boolean;
  anyDirty: boolean;
  anyConflict: boolean;
  lastError: boolean;
}): SyncIndicator {
  if (input.anyConflict) return 'conflict';
  if (!input.online && input.anyDirty) return 'offline';
  if (!input.online) return 'saved';
  if (input.saving) return 'saving';
  if (input.lastError) return 'error';
  if (input.anyDirty) return 'syncing';
  return 'saved';
}

export const INDICATOR_TEXT: Record<SyncIndicator, string> = {
  saved: 'Đã lưu',
  saving: 'Đang lưu…',
  offline: 'Offline — sẽ đồng bộ khi có mạng',
  conflict: 'Cần đồng bộ lại (xung đột)',
  error: 'Lỗi đồng bộ',
  syncing: 'Chờ đồng bộ…',
};

// ---------- Pull reconciliation (pure) ----------

export type PullAction =
  | { type: 'fetch'; id: string } // server copy is newer, or missing locally
  | { type: 'remove-local'; id: string }; // clean locally, deleted on the server

/**
 * Decide what a pull needs to do, given local trips, their sync meta and the server's
 * trip list. The critical invariant: a trip with no meta or with unpushed work is never
 * touched — pre-sync data and offline edits must be pushed, not "reconciled" away.
 */
export function reconcilePull(
  local: { id: string; version: number }[],
  meta: Record<string, TripSyncMeta | undefined>,
  serverList: { id: string; version: number }[],
): PullAction[] {
  const actions: PullAction[] = [];
  const serverIds = new Set(serverList.map((s) => s.id));
  for (const s of serverList) {
    const l = local.find((t) => t.id === s.id);
    if (!l) {
      actions.push({ type: 'fetch', id: s.id });
      continue;
    }
    const m = meta[s.id];
    const clean = m ? !m.dirty && !m.pendingDelete : true;
    const base = m ? m.syncedVersion : 0;
    if (clean && base > 0 && s.version > base) actions.push({ type: 'fetch', id: s.id });
  }
  for (const l of local) {
    if (serverIds.has(l.id)) continue;
    const m = meta[l.id];
    // Only remove trips the server definitely knew (synced, clean) — everything else
    // is local work that must survive (never uploaded, dirty, or pending delete).
    if (m && m.syncedVersion > 0 && !m.dirty && !m.pendingDelete)
      actions.push({ type: 'remove-local', id: l.id });
  }
  return actions;
}
