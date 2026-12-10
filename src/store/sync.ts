import { del, get, set } from 'idb-keyval';
import { create } from 'zustand';
import { api, ApiError, isNetworkError } from '../lib/api';
import type { Trip } from '../types/trip';
import { localDataWiped, storageKey } from '../lib/userKey';
import { useAuth } from './auth';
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
  resolveConflict as resolveConflictLogic,
  type SyncIndicator,
  type TripSyncMeta,
} from './syncLogic';
import { syncTripsFromStorage, tripsSaved, useTrips } from './trips';

// Namespaced per user, same reasoning as the trips store (lib/userKey.ts).
const META_KEY = storageKey('travel-planner:syncmeta');
const LEGACY_META_KEY = 'travel-planner:syncmeta';
const PUSH_DEBOUNCE_MS = 1500;
const LOCK_NAME = 'travel-planner:sync-leader';

type SyncState = {
  meta: Record<string, TripSyncMeta>;
  online: boolean;
  saving: boolean;
  lastError: boolean;
  /** Trips the server rejected as malformed (400) — need user attention, not retries. */
  invalidTrips: Record<string, true>;
  /**
   * Server copies of conflicted trips, waiting for the user to choose.
   * `null` means the trip was deleted on the server (410) — the choice is restore-or-discard.
   */
  conflicts: Record<string, Trip | null>;
  /** The server refused this build (426): the data is newer than it can draw (issue #74).
   *  Sync stops until the app is updated; local edits stay on the device. */
  mustUpdate: boolean;
  started: boolean;
  /** First-sync pull in flight — TripsPage shows skeleton cards instead of the empty
   *  state while a new device fetches its trips for the first time (sau phase-8). Only
   *  this tab's FIRST pull (later 'online' / "Đồng bộ ngay" pulls never raise it), cleared
   *  as soon as the pull is applied (not after the push), and mirrored to follower tabs
   *  over a BroadcastChannel (review PR #55). */
  pulling: boolean;
  /** This account's first pull has been applied (by this tab, or by the leader for a
   *  follower tab). Until then a trip missing from the store may just not be here yet —
   *  TripPage only treats it as gone after this (review PR #70). */
  pulled: boolean;
  /** The first pull failed (server error / unreachable) and none has succeeded since —
   *  also told to follower tabs, which never pull nor see the leader's `lastError`, so a
   *  missing trip says it could not load instead of a skeleton forever (review PR #70). */
  pullFailed: boolean;
  /** Trips the last pull listed on the server but could not fetch (a 5xx / timeout on
   *  that one trip): not "gone" — TripPage must not redirect away from them (review
   *  PR #70). Told to follower tabs with `pulled`. */
  unfetched: string[];
  indicator: SyncIndicator;
  /** Last time this tab finished a round with nothing left to push (ms epoch, not persisted). */
  lastSyncedAt?: number;
};

export const useSync = create<SyncState>()(() => ({
  meta: {},
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  saving: false,
  lastError: false,
  invalidTrips: {},
  conflicts: {},
  mustUpdate: false,
  started: false,
  pulling: false,
  pulled: false,
  pullFailed: false,
  unfetched: [],
  indicator: 'saved',
}));

/** Set while sync itself writes to the trips store, so edits aren't re-detected as local. */
let applyingRemote = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let draining = false;
/**
 * Only one tab pushes/pulls (review 1.7): multi-tab false conflicts happened because every
 * tab ran the same queue with diverging in-memory meta. Leadership is a Web Lock held for
 * the tab's lifetime; when the leader closes, a queued tab acquires it and boots its own
 * sync state from IndexedDB. Without navigator.locks every tab is its own leader (the old
 * behavior — better than nothing).
 */
let isLeader = false;

function persistMeta() {
  if (localDataWiped()) return; // wiped from another tab: never write it back (review PR #46)
  void set(META_KEY, useSync.getState().meta).catch(() => {});
}

function recompute() {
  const s = useSync.getState();
  const metas = Object.values(s.meta);
  useSync.setState({
    indicator: indicatorFor({
      online: s.online,
      saving: s.saving,
      anyDirty: metas.some((m) => m.dirty || m.pendingDelete),
      anyConflict: metas.some((m) => m.conflict),
      lastError: s.lastError,
    }),
  });
}

function setMeta(id: string, meta: TripSyncMeta) {
  useSync.setState((s) => ({ meta: { ...s.meta, [id]: meta } }));
  persistMeta();
  recompute();
}

/** Remove a trip's meta entirely (never-uploaded creates, finished deletes, discards). */
function dropMeta(id: string) {
  useSync.setState((s) => {
    const meta = { ...s.meta };
    delete meta[id];
    return { meta };
  });
  persistMeta();
}

function dropConflict(id: string) {
  useSync.setState((s) => {
    const conflicts = { ...s.conflicts };
    delete conflicts[id];
    return { conflicts };
  });
}

const metaFor = (id: string): TripSyncMeta => useSync.getState().meta[id] ?? newTripMeta();

/** Write to the trips store without triggering edit detection. */
function withRemote(fn: () => void) {
  applyingRemote = true;
  try {
    fn();
  } finally {
    applyingRemote = false;
  }
}

function replaceTripInStore(trip: Trip) {
  withRemote(() => {
    useTrips.setState((s) => {
      const exists = s.trips.some((t) => t.id === trip.id);
      return {
        trips: exists ? s.trips.map((t) => (t.id === trip.id ? trip : t)) : [...s.trips, trip],
      };
    });
  });
}

function removeTripFromStore(id: string) {
  withRemote(() => useTrips.setState((s) => ({ trips: s.trips.filter((t) => t.id !== id) })));
}

// ---------- Edit detection ----------

/**
 * An outdated tab that stepped down records only the entry it changed. Its in-memory meta is
 * frozen from before it stepped down, so writing the whole map would overwrite the new
 * leader's meta in IndexedDB (review PR #75).
 */
function writeMetaEntry(id: string, meta: TripSyncMeta | undefined) {
  useSync.setState((s) => {
    const next = { ...s.meta };
    if (meta) next[id] = meta;
    else delete next[id];
    return { meta: next };
  });
  if (localDataWiped()) return;
  void get<Record<string, TripSyncMeta>>(META_KEY)
    .then((stored) => {
      const next = { ...(stored ?? {}) };
      if (meta) next[id] = meta;
      else delete next[id];
      return set(META_KEY, next);
    })
    .catch(() => {});
}

function watchTrips(state: { trips: Trip[] }, prev: { trips: Trip[] }) {
  // An outdated tab has stepped down but still records its own edits: the bar says they are
  // kept and not sent yet, and they are pushed after the update (review PR #75).
  if (applyingRemote) return;
  const outdated = !isLeader;
  if (outdated && !useSync.getState().mustUpdate) return;
  const put = (id: string, next: TripSyncMeta) =>
    outdated ? writeMetaEntry(id, next) : setMeta(id, next);
  const before = new Map(prev.trips.map((t) => [t.id, t]));
  let changed = false;
  for (const t of state.trips) {
    if (before.get(t.id) === t) continue;
    put(t.id, onLocalEdit(metaFor(t.id)));
    changed = true;
  }
  for (const t of prev.trips) {
    if (state.trips.some((x) => x.id === t.id)) continue;
    const next = onLocalDelete(metaFor(t.id));
    if (next.pendingDelete) {
      put(t.id, next);
    } else if (outdated) {
      // Never uploaded: nothing to push — drop the meta entirely.
      writeMetaEntry(t.id, undefined);
    } else {
      dropMeta(t.id);
    }
    changed = true;
  }
  if (changed) {
    recompute();
    schedulePush();
  }
}

/** A fresh edit means the data may be valid again — clear the invalid marker so the next
 * drain actually attempts the push instead of skipping forever. */
export function clearInvalid(id: string) {
  if (!useSync.getState().invalidTrips[id]) return;
  useSync.setState((st) => {
    const next = { ...st.invalidTrips };
    delete next[id];
    return { invalidTrips: next };
  });
  const m = useSync.getState().meta[id];
  if (m) useSync.setState((st) => ({ meta: { ...st.meta, [id]: { ...m, invalid: false } } }));
}

// ---------- Push ----------

function schedulePush() {
  if (!isLeader) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void drainQueue(), PUSH_DEBOUNCE_MS);
}

async function drainQueue() {
  if (!isLeader) return;
  if (draining) return;
  if (!useSync.getState().online || useSync.getState().mustUpdate) return;
  if (useAuth.getState().status !== 'authed') return;
  draining = true;
  useSync.setState({ saving: true });
  recompute();
  try {
    // Issue #43: a trip edited in two tabs at once waits for the user's choice — pushing
    // this tab's side now would decide it for them.
    const tabConflicted = new Set(useTrips.getState().tabConflicts.map((c) => c.id));
    const entries = Object.entries(useSync.getState().meta)
      .filter(([id]) => !tabConflicted.has(id))
      .filter(([, m]) => (m.dirty || m.pendingDelete) && !(m.invalid && !m.dirty))
      .sort(([, a], [, b]) => pushOrder(a, b));
    for (const [id, m] of entries) {
      const authed = useAuth.getState().status === 'authed';
      if (!authed || !useSync.getState().online) break;
      try {
        if (m.pendingDelete) {
          await api.deleteTrip(id);
        } else {
          const trip = useTrips.getState().trips.find((t) => t.id === id);
          if (!trip) {
            // Gone locally (never-uploaded create that was deleted): nothing to push.
            dropMeta(id);
            continue;
          }
          // Review 1.1: remember exactly which object was sent. If the user edits while the
          // request is in flight, the store holds a NEW object — only a still-identical one
          // may be marked clean, otherwise the edit must stay dirty for the next round.
          const sent = trip;
          const res = await api.putTrip(putBody(sent, m));
          const now = useTrips.getState().trips.find((t) => t.id === id);
          if (now === sent) {
            replaceTripInStore({ ...sent, version: res.version, updatedAt: res.updatedAt });
            setMeta(id, { ...onPushOk(metaFor(id), res.version), invalid: false });
          } else {
            // Edited mid-flight: the server has the older snapshot — the newer one must
            // go up next round, but the base version DID move forward.
            if (now) replaceTripInStore({ ...now, version: res.version });
            setMeta(id, { ...metaFor(id), syncedVersion: res.version, dirty: true });
          }
          if (useSync.getState().lastError) useSync.setState({ lastError: false });
          if (useSync.getState().invalidTrips[id])
            useSync.setState((st) => {
              const next = { ...st.invalidTrips };
              delete next[id];
              return { invalidTrips: next };
            });
          continue;
        }
        // Delete succeeded (or the trip no longer exists).
        dropMeta(id);
      } catch (err) {
        if (err instanceof ApiError && err.status === 426) {
          // An older build than the data: retrying cannot help. Stop; the app asks to update.
          markMustUpdate();
          break;
        }
        if (err instanceof ApiError && err.status === 401) {
          // Re-checked first: the cookie may just have been rotated by another tab (S1).
          void useAuth
            .getState()
            .expireUnlessRotated()
            .then((expired) => {
              if (!expired) schedulePush();
            });
          break; // keep everything dirty; resume after the user logs back in
        }
        if (err instanceof ApiError && err.status === 409 && !m.pendingDelete) {
          const current = (err.body as { current?: Trip | null } | undefined)?.current;
          setMeta(id, onConflict(metaFor(id)));
          // current can be null (server never had it / already gone) — the conflict UI
          // must still offer a way out, so the sentinel rides along either way.
          useSync.setState((s) => ({ conflicts: { ...s.conflicts, [id]: current ?? null } }));
          continue;
        }
        if (err instanceof ApiError && err.status === 410 && !m.pendingDelete) {
          // Deleted on the server (another device) while we have unpushed local work:
          // not a version conflict — a restore-or-discard question (review 1.3/P3).
          setMeta(id, onConflict(metaFor(id)));
          useSync.setState((s) => ({ conflicts: { ...s.conflicts, [id]: null } }));
          continue;
        }
        if (err instanceof ApiError && err.status === 400 && !m.pendingDelete) {
          // The server validated and REJECTED the data itself — no retry will ever succeed,
          // and retrying forever would block every later edit of this trip (review 1.1).
          // Mark invalid: out of the queue, surfaced as a banner so the user can fix/export.
          setMeta(id, { ...metaFor(id), invalid: true, dirty: false });
          useSync.setState((st) => ({ invalidTrips: { ...st.invalidTrips, [id]: true } }));
          continue;
        }
        if (err instanceof ApiError && err.status === 404 && m.pendingDelete) {
          // Already gone on the server — that was the goal.
          dropMeta(id);
          continue;
        }
        useSync.setState({ lastError: true });
        // Review 1.3: a single broken trip must not block the queue. Network-level failure
        // means every later request fails too — pointless but harmless; a 5xx is exactly
        // the case where the other trips deserve their own attempt.
        if (isNetworkError(err)) break;
        continue;
      }
    }
  } finally {
    draining = false;
    const clean = !Object.values(useSync.getState().meta).some(
      (m) => m.dirty || m.pendingDelete || m.conflict,
    );
    useSync.setState((s) => ({
      saving: false,
      lastSyncedAt: clean && !s.lastError ? Date.now() : s.lastSyncedAt,
    }));
    recompute();
    // Review 1.2: edits that arrived while draining never scheduled anything (the timer
    // fired into the busy drain and returned early). If work remains, re-arm now.
    // Trips waiting on a two-tab choice don't count: the drain skips them, so re-arming
    // for them looped every 1.5 s ("Đang lưu" flickering) until the user chose (review
    // PR #46). Resolving the conflict is an edit, which schedules the push by itself.
    const waiting = new Set(useTrips.getState().tabConflicts.map((c) => c.id));
    const remaining = Object.entries(useSync.getState().meta).some(
      ([id, m]) => (m.dirty || m.pendingDelete) && !m.conflict && !waiting.has(id),
    );
    if (
      remaining &&
      useSync.getState().online &&
      !useSync.getState().mustUpdate &&
      useAuth.getState().status === 'authed'
    )
      schedulePush();
  }
}

// ---------- Pull ----------

/** Set once this tab has applied a pull — later pulls show no first-sync skeleton. */
let pulledOnce = false;
type PullMsg =
  | { type: 'pull'; on: boolean }
  | { type: 'pulled'; unfetched: string[] }
  | { type: 'pullFailed' }
  | { type: 'ask' };
let pullChannel: BroadcastChannel | null = null;
/** The server refused this build (426). Not broadcast: other tabs may already run the new
 *  build. This tab steps down so a queued tab can lead; the others learn about the update
 *  when they lead and get their own 426 (review PR #75). */
function markMustUpdate() {
  useSync.setState({ mustUpdate: true });
  giveUpLeadership();
}
/** The leader's first-pull flag, also told to follower tabs (they never pull themselves). */
function setFirstPull(on: boolean) {
  useSync.setState({ pulling: on });
  pullChannel?.postMessage({ type: 'pull', on } satisfies PullMsg);
}
/** Tell follower tabs a pull is applied — once this tab's storage write has landed, so
 *  they can read the trips it brought. */
function postPulled() {
  void tripsSaved().then(() =>
    pullChannel?.postMessage({
      type: 'pulled',
      unfetched: useSync.getState().unfetched,
    } satisfies PullMsg),
  );
}
/** Follower tabs mirror the leader's first-pull flag; a tab opened mid-pull asks for it. */
function listenForPull() {
  if (typeof BroadcastChannel === 'undefined') return;
  pullChannel = new BroadcastChannel(storageKey('travel-planner:sync-pull'));
  pullChannel.onmessage = (e: MessageEvent<PullMsg>) => {
    if (e.data.type === 'pull') {
      if (!isLeader) useSync.setState({ pulling: e.data.on });
    } else if (e.data.type === 'pulled') {
      // Read the trips the leader just stored before saying the pull is done: otherwise
      // a trip page here sees "pulled" before the trip arrives and leaves (review PR #70).
      const unfetched = e.data.unfetched ?? [];
      if (!isLeader)
        void syncTripsFromStorage().then(() =>
          useSync.setState({ pulled: true, pullFailed: false, unfetched }),
        );
    } else if (e.data.type === 'pullFailed') {
      if (!isLeader) useSync.setState({ pullFailed: true });
    } else if (isLeader) {
      if (useSync.getState().pulling)
        pullChannel?.postMessage({ type: 'pull', on: true } satisfies PullMsg);
      if (pulledOnce) postPulled();
      else if (useSync.getState().pullFailed)
        pullChannel?.postMessage({ type: 'pullFailed' } satisfies PullMsg);
    }
  };
  pullChannel.postMessage({ type: 'ask' } satisfies PullMsg);
}

let pulling = false;
async function initialSync() {
  if (!isLeader) return;
  if (useAuth.getState().status !== 'authed') return;
  // Re-entrancy guard (review UI-1): "Đồng bộ ngay" tapped twice must not run two pulls
  // in parallel — harmless to data (drainQueue has its own guard) but doubles traffic.
  if (pulling || useSync.getState().mustUpdate) return;
  pulling = true;
  const first = !pulledOnce;
  if (first) setFirstPull(true);
  try {
    try {
      const { trips: serverList } = await api.listTrips();
      const local = useTrips.getState().trips.map((t) => ({ id: t.id, version: t.version }));
      const actions = reconcilePull(local, useSync.getState().meta, serverList);
      const unfetched: string[] = [];
      for (const action of actions) {
        if (action.type === 'remove-local') {
          removeTripFromStore(action.id);
          dropMeta(action.id);
          continue;
        }
        try {
          const { trip } = await api.getTrip(action.id);
          const m = useSync.getState().meta[action.id];
          // Never overwrite unpushed work — re-checked right before applying.
          if (m && (m.dirty || m.pendingDelete)) continue;
          replaceTripInStore(trip);
          setMeta(action.id, onServerCopy(m ?? cleanMeta(trip.version), trip.version));
        } catch (err) {
          // An outdated build is not a per-trip failure: stop the pull (outer catch sets the flag).
          if (err instanceof ApiError && err.status === 426) throw err;
          // A single fetch failing shouldn't stop the rest — but that trip is not "gone".
          unfetched.push(action.id);
        }
      }
      useSync.setState({ lastError: false });
      pulledOnce = true;
      useSync.setState({ pulled: true, pullFailed: false, unfetched });
      postPulled();
      // The list is in — drop the skeleton now; the push below can take a while.
      if (first) setFirstPull(false);
    } catch (err) {
      const outdated = err instanceof ApiError && err.status === 426;
      if (outdated) markMustUpdate();
      if (err instanceof ApiError && err.status === 401)
        void useAuth.getState().expireUnlessRotated(); // see drainQueue
      else {
        // 426 is not a sync error: this build is older than the data and UpdatePrompt asks
        // to update. "pullFailed" is still told below, so a trip page stops waiting and says
        // why (review PR #75).
        if (!outdated) useSync.setState({ lastError: true });
        // `unfetched` is kept on purpose: those trips are not in the store, and clearing the
        // list would let TripPage read the trip as gone while the server still has it.
        // A 426 is not told to followers: they show the network message otherwise. They keep
        // waiting until they lead and get their own 426 (review PR #75).
        if (!pulledOnce) {
          useSync.setState({ pullFailed: true });
          if (!outdated) pullChannel?.postMessage({ type: 'pullFailed' } satisfies PullMsg);
        }
      }
      return;
    }
    persistMeta();
    recompute();
    await drainQueue();
  } finally {
    pulling = false;
    if (first && useSync.getState().pulling) setFirstPull(false);
  }
}

/**
 * "Đồng bộ ngay" from the status sheet: pull + push now instead of waiting for the
 * debounce / the next online event. No-op in a non-leader tab or when offline.
 */
export function syncNow(): Promise<void> {
  if (!useSync.getState().online) return Promise.resolve();
  return initialSync();
}

// ---------- Conflict resolution ----------

export function resolveConflictMine(id: string) {
  const server = useSync.getState().conflicts[id];
  dropConflict(id);
  if (server === undefined) return;
  if (server === null) {
    // Server deleted it: "mine" means restore — as a brand-new trip with a fresh id,
    // because the old id is tombstoned forever (410, review 1.3).
    const local = useTrips.getState().trips.find((t) => t.id === id);
    dropMeta(id);
    if (!local) {
      recompute();
      return;
    }
    const copy: Trip = { ...local, id: crypto.randomUUID(), version: 0 };
    withRemote(() => {
      useTrips.setState((s) => ({
        trips: [...s.trips.filter((t) => t.id !== id), copy],
      }));
    });
    setMeta(copy.id, newTripMeta());
    recompute();
    schedulePush();
    return;
  }
  setMeta(id, resolveConflictLogic(metaFor(id), 'mine', server.version));
  recompute();
  schedulePush();
}

export function resolveConflictTheirs(id: string) {
  const server = useSync.getState().conflicts[id];
  dropConflict(id);
  if (server === undefined) return;
  if (server === null) {
    // Server deleted it: "theirs" means accept the deletion.
    dropMeta(id);
    removeTripFromStore(id);
    recompute();
    return;
  }
  replaceTripInStore(server);
  setMeta(id, resolveConflictLogic(metaFor(id), 'theirs', server.version));
  recompute();
}

// ---------- Boot ----------

/** Seed in-memory meta from IndexedDB and reconcile with the server (leader-only work). */
async function bootLeaderState() {
  let stored = await get<Record<string, TripSyncMeta>>(META_KEY).catch(() => undefined);
  // One-time migration of pre-multi-user sync metadata (same reasoning as trips.ts).
  if ((!stored || Object.keys(stored).length === 0) && META_KEY !== LEGACY_META_KEY) {
    const legacy = await get<Record<string, TripSyncMeta>>(LEGACY_META_KEY).catch(() => undefined);
    if (legacy && Object.keys(legacy).length > 0) {
      stored = legacy;
      void del(LEGACY_META_KEY).catch(() => {});
    }
  }
  if (stored) useSync.setState({ meta: stored });
  // Migration path for pre-sync data: every trip without meta is treated as local
  // work that was never uploaded — it must be pushed, never "reconciled" away.
  const meta = { ...useSync.getState().meta };
  let seeded = false;
  for (const t of useTrips.getState().trips) {
    if (!meta[t.id]) {
      meta[t.id] = newTripMeta();
      seeded = true;
    }
  }
  if (seeded) {
    useSync.setState({ meta });
    persistMeta();
  }
  recompute();
  if (useAuth.getState().status === 'authed') void initialSync();
}

function assumeLeadership() {
  if (isLeader) return;
  isLeader = true;
  void bootLeaderState();
}

/** Ends the lock callback, so the lock passes to the next queued tab. */
let releaseLeaderLock: (() => void) | undefined;
function giveUpLeadership() {
  if (!isLeader) return;
  isLeader = false;
  releaseLeaderLock?.();
  releaseLeaderLock = undefined;
}

function electLeader() {
  type LocksAPI = { request: (name: string, cb: () => Promise<void>) => Promise<unknown> };
  const locks = (navigator as { locks?: LocksAPI }).locks;
  if (!locks) {
    assumeLeadership();
    return;
  }
  // Held until this tab closes or gives up (markMustUpdate); the browser then hands the lock
  // to the next queued tab's request.
  void locks
    .request(LOCK_NAME, () => {
      assumeLeadership();
      return new Promise<void>((release) => {
        releaseLeaderLock = release;
      });
    })
    .catch(() => {});
}

export function startSync() {
  if (useSync.getState().started) return;
  useSync.setState({ started: true });

  listenForPull();
  electLeader();
  useTrips.subscribe(watchTrips);

  window.addEventListener('online', () => {
    useSync.setState({ online: true });
    recompute();
    void initialSync();
  });
  window.addEventListener('offline', () => {
    useSync.setState({ online: false });
    recompute();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && useAuth.getState().status === 'authed') void drainQueue();
  });

  useAuth.subscribe((state, prev) => {
    if (state.status === 'authed' && prev.status !== 'authed') {
      pulledOnce = false; // a (re)login's first pull may be another account's first sync
      useSync.setState({ pulled: false, pullFailed: false, unfetched: [] });
      // The channel name carries the uid: a different account logged in without a reload
      // must talk to ITS tabs, not the previous account's (review PR #55).
      if (pullChannel && pullChannel.name !== storageKey('travel-planner:sync-pull')) {
        pullChannel.close();
        listenForPull();
      }
      void initialSync();
    }
  });
}

/** Tests and hot reloads need a way back to the initial state. */
export function _resetSyncForTests() {
  clearTimeout(pushTimer);
  draining = false;
  isLeader = false;
  releaseLeaderLock = undefined;
  pulledOnce = false;
  pullChannel?.close();
  pullChannel = null;
  useSync.setState({
    meta: {},
    saving: false,
    lastError: false,
    mustUpdate: false,
    conflicts: {},
    started: false,
    pulling: false,
    pulled: false,
    pullFailed: false,
    unfetched: [],
    indicator: 'saved',
  });
}
