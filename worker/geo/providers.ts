/**
 * Vietnamese geocoders for /geo/resolve (issue #91). VietMap first: good with addresses,
 * capped here at 500 requests a day (its Trial's limit), whatever the plan. Goong after it,
 * for names, and only when VietMap is not sure: it bills after its credit, so it is capped
 * here too. Each adapter answers with the same Place[] as Photon, so the matching rules in
 * mapsQuery.ts stay put.
 */
import { VN_BBOX } from '../../src/lib/geo';
import type { Place } from '../../src/types/trip';

/** 'skip' = not set up (no key, no database): never asked, and that will not change.
 *  'busy' = refused THIS time: cap or Trial spent, key refused, rate limit, a malformed
 *  reply, the quota table failing. Not asked again in the same paste (review #92).
 *  'late' = not sent for lack of time (a slow page or D1, a spent window, aborted): the
 *  next variant, with its own window, may ask again (review #92).
 *  null = asked, NOT answered (timeout, outage).
 *  'busy', 'late' and null all mean a better answer may come later: the run's answer is
 *  then kept a day, not 30 (review #92). */
export type Answer = Place[] | 'skip' | 'busy' | 'late' | null;
type Env = {
  DB?: D1Database;
  VIETMAP_API_KEY?: string;
  GOONG_API_KEY?: string;
  /** Keeps work alive after the response (waitUntil): a late refund (review #92). */
  defer?: (p: Promise<unknown>) => void;
};

/** Goong is sent only with at least this much time left: a request that times out is
 *  still billed (review #92). */
export const GOONG_MIN_MS = 800;
/** VietMap needs this much left after its reservation for a lookup (search + place) to
 *  have a fair chance: less, and nothing is sent — a timeout stays counted (review #92).
 *  A lookup reserves BOTH its requests first, so with 1 use left of the day's cap no lookup
 *  starts: in practice the cap is reached at 499 or 500 requests (review #92). */
export const VIETMAP_MIN_MS = 600;
/** The time a lookup may use: what is left, and a signal for it (asked for only once the
 *  quota is reserved, so the D1 write never hides inside a running timeout). */
export type Clock = { left: () => number; signal: () => AbortSignal | null };

/** Goong's free credit covers ~28,500 lookups; these caps keep it under ~1.75 USD a month. */
export const GOONG_DAILY_CAP = 17;
export const GOONG_MONTHLY_CAP = 500;
/** VietMap requests a day (search + place each count), the Trial's own limit. A hard cap in
 *  code too: should the key ever be on a paid plan, usage still stops here. */
export const VIETMAP_DAILY_CAP = 500;

/** Periods in Vietnam time (UTC+7, no DST): a "day" ends at local midnight, not 07:00
 *  (review #92). Which time zone VietMap / Goong reset their own quotas in is not verified:
 *  if it is UTC, they may refuse with 429 near the limit → 'busy', nothing billed, only a
 *  degraded run. One row per provider and period — about 2 a day, small enough to keep. */
const day = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const month = () => day().slice(0, 7);

let quotaErrorLogged = false;

/** `p`, or `fallback` once `ms` pass: a slow D1 never holds a paste past its budget
 *  (review #92). The write itself may still land later: then a use is counted that was
 *  never sent — too many, the safe side, never a request past the cap. */
function inTime<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), Math.max(ms, 0));
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/** Reserve `n` uses in `period`, all or none, in ONE statement (two pastes at once can never
 *  both pass the cap). false when they do not fit under `cap`, or when the database fails
 *  (e.g. migration 0007 not applied): a use that cannot be counted is never sent (fail
 *  closed), and that failure is logged once per isolate so the setup mistake shows. */
async function takeQuota(
  db: D1Database,
  provider: string,
  period: string,
  cap: number,
  n = 1,
): Promise<boolean> {
  if (n > cap) return false;
  try {
    const r = await db
      .prepare(
        'INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?) ON CONFLICT (provider, period) DO UPDATE SET used = used + ? WHERE used + ? <= ?',
      )
      .bind(provider, period, n, n, n, cap)
      .run();
    return r.meta.changes === 1;
  } catch (e) {
    if (!quotaErrorLogged) {
      quotaErrorLogged = true;
      console.error('geo_quota unavailable (migration 0007 applied?):', String(e));
    }
    return false;
  }
}

let slowLogged = false;

/** takeQuota, given up once the lookup's time is spent ('busy', nothing sent). Should the
 *  write land after that, the uses it took are given back — never sent — so a slow D1 does
 *  not quietly lower the real cap; logged once per isolate (review #92). */
async function reserve(
  db: D1Database,
  provider: string,
  period: string,
  cap: number,
  time: Clock,
  defer: Env['defer'],
  n = 1,
): Promise<'ok' | 'busy' | 'late'> {
  const taken = takeQuota(db, provider, period, cap, n);
  const got = await inTime(
    taken.then((ok) => (ok ? 'ok' : 'busy')),
    time.left(),
    'late' as const,
  );
  if (got === 'late') {
    // Kept alive past the response (waitUntil): the write may land after it.
    const late = taken.then((got) => {
      if (!got) return; // refused, or failed: nothing was taken
      if (!slowLogged) {
        slowLogged = true;
        console.warn('geo_quota write slower than the lookup: reservation given back');
      }
      return refundQuota(db, provider, [period], n);
    });
    defer?.(late);
  }
  return got;
}

/** Give back `n` uses that were never SENT. A request that left the Worker is never given
 *  back, whatever came back: the caps bound what is sent, not what we hope is billed. */
async function refundQuota(db: D1Database, provider: string, periods: string[], n = 1) {
  if (n <= 0) return;
  try {
    await db.batch(
      periods.map((period) =>
        db
          .prepare('UPDATE geo_quota SET used = MAX(used - ?, 0) WHERE provider = ? AND period = ?')
          .bind(n, provider, period),
      ),
    );
  } catch {
    // counted too many: the safe side
  }
}

/** refundQuota, handed to waitUntil so it always lands, and waited for only within the
 *  lookup's time left — never past the paste's budget (review #92). With time left, the
 *  next variant's reservation sees it. */
function refund(
  db: D1Database,
  provider: string,
  periods: string[],
  time: Clock,
  defer: Env['defer'],
  n = 1,
): Promise<void> {
  const done = refundQuota(db, provider, periods, n);
  defer?.(done);
  return inTime(done, time.left(), undefined);
}

/** The JSON body of a 2xx; the status of any other reply; null when no reply came
 *  (timeout, network) or the body was not JSON. */
async function getJson(
  url: string,
  signal: AbortSignal,
): Promise<{ body: unknown } | number | null> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return res.status;
    }
    return { body: await res.json() };
  } catch {
    return null;
  }
}

/** The provider said no on purpose (bad key, quota/Trial spent, rate limit): a skip until
 *  that changes, not an outage — the run is not made partial by it (review #92). */
const REFUSED = new Set([401, 402, 403, 429]);

const keyLogged = new Set<string>();
/** 'busy' for a refusal; a 401/403 (wrong or revoked key — or a spent Trial, which cannot be
 *  told apart) is logged once per isolate and provider, so a bad key does not fail
 *  silently (review #92). Other statuses: not answered (null). */
function refusal(provider: string, status: number): 'busy' | null {
  if ((status === 401 || status === 403) && !keyLogged.has(provider)) {
    keyLogged.add(provider);
    console.warn(`${provider} refused the key (HTTP ${status}): check the key or its plan`);
  }
  return REFUSED.has(status) ? 'busy' : null;
}

/** A coordinate from a provider: a finite number, never "" → 0 or NaN (review #92). */
const coord = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
const [MIN_LNG, MIN_LAT, MAX_LNG, MAX_LAT] = VN_BBOX.split(',').map(Number) as [
  number,
  number,
  number,
  number,
];
/** A usable point: inside Vietnam's box (Photon's own filter), so a (0,0) or out-of-range
 *  point from a record with no geometry is dropped, never pinned (review #92). */
const inVietnam = (lat: number, lng: number) =>
  lat >= MIN_LAT && lat <= MAX_LAT && lng >= MIN_LNG && lng <= MAX_LNG;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** VietMap search, then the place of its top hit (one extra call, so only the top one).
 *  Capped at VIETMAP_DAILY_CAP requests a day: BOTH requests of a lookup are reserved before
 *  the first is sent, so a lookup never starts unless it can finish under the cap. Only a
 *  request never sent (no hit, so no place call) is given back. Every request that left the Worker stays counted, whatever came back (timeout,
 *  4xx/5xx, a broken body): requests sent can never pass the cap, however VietMap bills. */
export async function vietmapPlaces(query: string, env: Env, time: Clock): Promise<Answer> {
  if (!env.VIETMAP_API_KEY || !env.DB) return 'skip';
  // Not asked for lack of time: VietMap was not consulted — late, not skip (review #92).
  if (time.left() < VIETMAP_MIN_MS) return 'late';
  const d = day();
  const held = await reserve(env.DB, 'vietmap', d, VIETMAP_DAILY_CAP, time, env.defer, 2);
  if (held !== 'ok') return held;
  // The signal only now, after the D1 write, and only with enough time left (review #92).
  const signal = time.left() >= VIETMAP_MIN_MS ? time.signal() : null;
  if (!signal) {
    await refund(env.DB, 'vietmap', [d], time, env.defer, 2); // never sent
    return 'late';
  }
  let billed = 0; // requests sent
  try {
    return await vietmapLookup(query, env.VIETMAP_API_KEY, signal, () => billed++);
  } finally {
    // Awaited, one D1 write: the next variant's reservation must see it, or a lookup near the
    // cap is refused for a use already given back (review #92).
    await refund(env.DB, 'vietmap', [d], time, env.defer, 2 - billed);
  }
}

async function vietmapLookup(
  query: string,
  apiKey: string,
  signal: AbortSignal,
  onSend: () => void,
): Promise<Answer> {
  const key = encodeURIComponent(apiKey);
  // Aborted already (the page's pin won, or the time ran out): fetch would send nothing, so
  // it is not counted — the reserved use is given back (review #92).
  if (signal.aborted) return 'late';
  onSend();
  const hits = await getJson(
    `https://maps.vietmap.vn/api/search/v4?apikey=${key}&text=${encodeURIComponent(query)}`,
    signal,
  );
  if (hits === null) return null;
  if (typeof hits === 'number') return refusal('vietmap', hits);
  // A 200 that is not a list is the Trial's error object: refused, not a crash (review #92).
  if (!Array.isArray(hits.body)) return 'busy';
  const top = hits.body.find((h) => isObject(h) && typeof h.ref_id === 'string' && h.ref_id);
  if (!isObject(top)) return [];
  if (signal.aborted) return null;
  onSend();
  const got = await getJson(
    `https://maps.vietmap.vn/api/place/v4?apikey=${key}&refid=${encodeURIComponent(String(top.ref_id))}`,
    signal,
  );
  if (got === null) return null;
  if (typeof got === 'number') return refusal('vietmap', got);
  const p = got.body;
  if (!isObject(p)) return 'busy'; // a malformed reply is no real "nothing here" (review #92)
  const lat = coord(p.lat);
  const lng = coord(p.lng);
  const display = typeof p.display === 'string' ? p.display : undefined;
  // Never the query as the name: the matcher would then confirm the query against itself,
  // wherever the point is. No name and no address → not a place to offer (review #92).
  const name = (typeof p.name === 'string' && p.name) || display;
  return name && inVietnam(lat, lng) ? [{ name, lat, lng, address: display }] : [];
}

/** Goong forward geocoding: one request per lookup, counted against both caps first.
 *  Sent only with GOONG_MIN_MS left, checked before and after the quota writes; the
 *  signal is asked for only then, and only then is Goong "asked". */
export async function goongPlaces(query: string, env: Env, time: Clock): Promise<Answer> {
  if (!env.GOONG_API_KEY || !env.DB) return 'skip';
  // Too late to be worth a billed request: not consulted — late (review #92).
  if (time.left() < GOONG_MIN_MS) return 'late';
  const d = day();
  const m = month();
  // The month first: it is the cap usually reached, and a full month then never holds a
  // day use that another paste could have been refused on (review #92).
  const monthHeld = await reserve(env.DB, 'goong', m, GOONG_MONTHLY_CAP, time, env.defer);
  if (monthHeld !== 'ok') return monthHeld;
  const dayHeld = await reserve(env.DB, 'goong', d, GOONG_DAILY_CAP, time, env.defer);
  if (dayHeld !== 'ok') {
    await refund(env.DB, 'goong', [m], time, env.defer); // the day refused: month not charged
    return dayHeld;
  }
  const live = time.left() >= GOONG_MIN_MS ? time.signal() : null;
  // Aborted already (the page's pin won, Photon was sure): fetch would send nothing, so the
  // use is given back like any request never sent (review #92).
  if (!live || live.aborted) {
    await refund(env.DB, 'goong', [d, m], time, env.defer); // never sent
    return 'late';
  }
  const res = await getJson(
    `https://rsapi.goong.io/geocode?address=${encodeURIComponent(query)}&api_key=${encodeURIComponent(env.GOONG_API_KEY)}`,
    live,
  );
  // Sent = counted, whatever came back (timeout, 4xx/5xx, a broken body): never given back,
  // so requests sent can never pass the caps, however Goong bills its errors.
  if (typeof res === 'number') return refusal('goong', res);
  if (res === null) return null;
  const results = isObject(res.body) ? res.body.results : undefined;
  // No `results` list (e.g. a 200 carrying an error object): not a real "nothing here".
  if (!Array.isArray(results)) return 'busy';
  return results.flatMap((r) => {
    const at = isObject(r) && isObject(r.geometry) ? r.geometry.location : undefined;
    if (!isObject(at)) return [];
    const lat = coord(at.lat);
    const lng = coord(at.lng);
    if (!inVietnam(lat, lng)) return []; // NaN fails too
    const address = typeof r.formatted_address === 'string' ? r.formatted_address : undefined;
    const name = (typeof r.name === 'string' && r.name) || address;
    return name ? [{ name, lat, lng, address }] : []; // never the query as the name (review #92)
  });
}
