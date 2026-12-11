/**
 * Vietnamese geocoders for /geo/resolve (issue #91). VietMap first: good with addresses,
 * capped here at 500 requests a day (its Trial's limit), whatever the plan. Goong after it,
 * for names, and only when VietMap is not sure: it bills after its credit, so it is capped
 * here too. Each adapter answers with the same Place[] as Photon, so the matching rules in
 * mapsQuery.ts stay put.
 */
import type { Place } from '../../src/types/trip';

/** 'skip' = not asked: not set up (no key, no database, quota table failing) or not sent for
 *  lack of time — nothing failed, nothing to wait for.
 *  'busy' = refused for now (quota or Trial spent, rate limit, key refused): maybe tomorrow.
 *  null = asked, NOT answered (timeout, outage).
 *  'busy' and null both mean a better answer may come later: the run's answer is then kept
 *  a day, not 30 (review #92). */
export type Answer = Place[] | 'skip' | 'busy' | null;
type Env = {
  DB?: D1Database;
  VIETMAP_API_KEY?: string;
  GOONG_API_KEY?: string;
  /** Keeps a background write alive after the response (executionCtx.waitUntil). */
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
 *  (review #92). One row per provider and period — about 2 a day, small enough to keep. */
const day = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const month = () => day().slice(0, 7);

let quotaErrorLogged = false;

/** Reserve `n` uses in `period`, all or none, in ONE statement (two pastes at once can never
 *  both pass the cap): 'ok', or 'full' when they do not fit under `cap`, or 'error' when the
 *  database fails (e.g. migration 0007 not applied) — a use that cannot be counted is never
 *  sent (fail closed); the provider is then skipped as not set up, not as "busy", and the
 *  failure is logged once per isolate so the setup mistake shows (review #92). */
async function takeQuota(
  db: D1Database,
  provider: string,
  period: string,
  cap: number,
  n = 1,
): Promise<'ok' | 'full' | 'error'> {
  if (n > cap) return 'full';
  try {
    const r = await db
      .prepare(
        'INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?) ON CONFLICT (provider, period) DO UPDATE SET used = used + ? WHERE used + ? <= ?',
      )
      .bind(provider, period, n, n, n, cap)
      .run();
    return r.meta.changes === 1 ? 'ok' : 'full';
  } catch (e) {
    if (!quotaErrorLogged) {
      quotaErrorLogged = true;
      console.error('geo_quota unavailable (migration 0007 applied?):', String(e));
    }
    return 'error';
  }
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

/** A coordinate from a provider: a finite number, never "" → 0 or NaN (review #92). */
const coord = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** VietMap search, then the place of its top hit (one extra call, so only the top one).
 *  Capped at VIETMAP_DAILY_CAP requests a day: BOTH requests of a lookup are reserved before
 *  the first is sent, so a lookup never starts unless it can finish under the cap. Only a
 *  request never sent (no hit, so no place call) is given back, in the background when it
 *  can be. Every request that left the Worker stays counted, whatever came back (timeout,
 *  4xx/5xx, a broken body): requests sent can never pass the cap, however VietMap bills. */
export async function vietmapPlaces(query: string, env: Env, time: Clock): Promise<Answer> {
  if (!env.VIETMAP_API_KEY || !env.DB) return 'skip';
  // Not sent for lack of time is a skip, not an outage: nothing failed (review #92).
  if (time.left() < VIETMAP_MIN_MS) return 'skip';
  const d = day();
  const taken = await takeQuota(env.DB, 'vietmap', d, VIETMAP_DAILY_CAP, 2);
  if (taken !== 'ok') return taken === 'full' ? 'busy' : 'skip';
  // The signal only now, after the D1 write, and only with enough time left (review #92).
  const signal = time.left() >= VIETMAP_MIN_MS ? time.signal() : null;
  if (!signal) {
    await refundQuota(env.DB, 'vietmap', [d], 2); // never sent
    return 'skip';
  }
  let billed = 0; // requests sent
  try {
    return await vietmapLookup(query, env.VIETMAP_API_KEY, signal, () => billed++);
  } finally {
    const refund = refundQuota(env.DB, 'vietmap', [d], 2 - billed);
    if (env.defer) env.defer(refund);
    else await refund;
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
  if (signal.aborted) return null;
  onSend();
  const hits = await getJson(
    `https://maps.vietmap.vn/api/search/v4?apikey=${key}&text=${encodeURIComponent(query)}`,
    signal,
  );
  if (hits === null) return null;
  if (typeof hits === 'number') return REFUSED.has(hits) ? 'busy' : null;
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
  if (typeof got === 'number') return REFUSED.has(got) ? 'busy' : null;
  const p = got.body;
  if (!isObject(p)) return [];
  const lat = coord(p.lat);
  const lng = coord(p.lng);
  const display = typeof p.display === 'string' ? p.display : undefined;
  // Never the query as the name: the matcher would then confirm the query against itself,
  // wherever the point is. No name and no address → not a place to offer (review #92).
  const name = (typeof p.name === 'string' && p.name) || display;
  return name && Number.isFinite(lat) && Number.isFinite(lng)
    ? [{ name, lat, lng, address: display }]
    : [];
}

/** Goong forward geocoding: one request per lookup, counted against both caps first.
 *  Sent only with GOONG_MIN_MS left, checked before and after the quota writes; the
 *  signal is asked for only then, and only then is Goong "asked". */
export async function goongPlaces(query: string, env: Env, time: Clock): Promise<Answer> {
  if (!env.GOONG_API_KEY || !env.DB) return 'skip';
  // Too late to be worth a billed request: a skip, not an outage (review #92).
  if (time.left() < GOONG_MIN_MS) return 'skip';
  const d = day();
  const m = month();
  // The month first: it is the cap usually reached, and a full month then never holds a
  // day use that another paste could have been refused on (review #92).
  const month1 = await takeQuota(env.DB, 'goong', m, GOONG_MONTHLY_CAP);
  if (month1 !== 'ok') return month1 === 'full' ? 'busy' : 'skip';
  const day1 = await takeQuota(env.DB, 'goong', d, GOONG_DAILY_CAP);
  if (day1 !== 'ok') {
    await refundQuota(env.DB, 'goong', [m]); // the day refused: the month is not charged
    return day1 === 'full' ? 'busy' : 'skip';
  }
  const live = time.left() >= GOONG_MIN_MS ? time.signal() : null;
  if (!live) {
    await refundQuota(env.DB, 'goong', [d, m]); // no time left: never sent
    return 'skip';
  }
  const res = await getJson(
    `https://rsapi.goong.io/geocode?address=${encodeURIComponent(query)}&api_key=${encodeURIComponent(env.GOONG_API_KEY)}`,
    live,
  );
  // Sent = counted, whatever came back (timeout, 4xx/5xx, a broken body): never given back,
  // so requests sent can never pass the caps, however Goong bills its errors.
  if (typeof res === 'number') return REFUSED.has(res) ? 'busy' : null;
  if (res === null) return null;
  const results = isObject(res.body) ? res.body.results : undefined;
  if (!Array.isArray(results)) return [];
  return results.flatMap((r) => {
    const at = isObject(r) && isObject(r.geometry) ? r.geometry.location : undefined;
    if (!isObject(at)) return [];
    const lat = coord(at.lat);
    const lng = coord(at.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    const address = typeof r.formatted_address === 'string' ? r.formatted_address : undefined;
    const name = (typeof r.name === 'string' && r.name) || address;
    return name ? [{ name, lat, lng, address }] : []; // never the query as the name (review #92)
  });
}
