/**
 * Vietnamese geocoders for /geo/resolve (issue #91). VietMap first: good with addresses,
 * and its Trial stops itself at 500 a day. Goong after it, for names, and only when
 * VietMap is not sure: it bills after its credit, so it is capped here. Each adapter
 * answers with the same Place[] as Photon, so the matching rules in mapsQuery.ts stay put.
 */
import type { Place } from '../../src/types/trip';

/** 'skip' = not set up (no key, no database): never asked, nothing to wait for.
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
/** The time a Goong lookup may use: what is left, and a signal for it. */
export type Clock = { left: () => number; signal: () => AbortSignal | null };

/** Goong's free credit covers ~28,500 lookups; these caps keep it under ~1.75 USD a month. */
export const GOONG_DAILY_CAP = 17;
export const GOONG_MONTHLY_CAP = 500;

/** Periods in Vietnam time (UTC+7, no DST): a "day" ends at local midnight, not 07:00
 *  (review #92). One row per provider and period — about 2 a day, small enough to keep. */
const day = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const month = () => day().slice(0, 7);

/** Count one use in `period`; false when that period's cap is already reached, or when the
 *  database fails — a D1 problem only skips the provider, never fails the request (review #92). */
async function takeQuota(db: D1Database, provider: string, period: string, cap: number) {
  try {
    const r = await db
      .prepare(
        'INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, 1) ON CONFLICT (provider, period) DO UPDATE SET used = used + 1 WHERE used < ?',
      )
      .bind(provider, period, cap)
      .run();
    return r.meta.changes === 1;
  } catch {
    return false;
  }
}

/** Give back one use: a lookup that got no answer (timeout, 5xx) is not charged (review #92). */
async function refundQuota(db: D1Database, provider: string, periods: string[]) {
  try {
    await db.batch(
      periods.map((period) =>
        db
          .prepare(
            'UPDATE geo_quota SET used = used - 1 WHERE provider = ? AND period = ? AND used > 0',
          )
          .bind(provider, period),
      ),
    );
  } catch {
    // counted once too many: the safe side
  }
}

/** Add `n` uses with no cap: a count to watch, never a gate. A D1 failure is ignored. */
async function countUse(db: D1Database, provider: string, period: string, n: number) {
  if (n <= 0) return;
  try {
    await db
      .prepare(
        'INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?) ON CONFLICT (provider, period) DO UPDATE SET used = used + ?',
      )
      .bind(provider, period, n, n)
      .run();
  } catch {
    // only a count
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
 *  Its Trial stops itself at 500 requests a day: each request sent is counted afterwards
 *  (search and place, so the count matches the Trial's), and its refusal is a skip. */
export async function vietmapPlaces(
  query: string,
  env: Env,
  signal: AbortSignal | null,
): Promise<Answer> {
  if (!env.VIETMAP_API_KEY || !env.DB) return 'skip';
  if (!signal) return null;
  let sent = 0;
  try {
    return await vietmapLookup(query, env.VIETMAP_API_KEY, signal, () => sent++);
  } finally {
    // After the calls, not before, and in the background when it can be: the count never
    // takes from the network time nor delays the next source (review #92).
    const counted = countUse(env.DB, 'vietmap', day(), sent);
    if (env.defer) env.defer(counted);
    else await counted;
  }
}

async function vietmapLookup(
  query: string,
  apiKey: string,
  signal: AbortSignal,
  onSend: () => void,
): Promise<Answer> {
  const key = encodeURIComponent(apiKey);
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
  if (time.left() < GOONG_MIN_MS) return null; // too late to be worth a billed request
  const d = day();
  const m = month();
  if (!(await takeQuota(env.DB, 'goong', d, GOONG_DAILY_CAP))) return 'busy';
  if (!(await takeQuota(env.DB, 'goong', m, GOONG_MONTHLY_CAP))) {
    await refundQuota(env.DB, 'goong', [d]); // the month refused: the day is not charged
    return 'busy';
  }
  const live = time.left() >= GOONG_MIN_MS ? time.signal() : null;
  if (!live) {
    await refundQuota(env.DB, 'goong', [d, m]); // no time left: never sent
    return null;
  }
  const res = await getJson(
    `https://rsapi.goong.io/geocode?address=${encodeURIComponent(query)}&api_key=${encodeURIComponent(env.GOONG_API_KEY)}`,
    live,
  );
  // Refund only a reply that says it was not served (4xx/5xx). A timeout or a network
  // error after sending may still be billed: kept counted, the caps stay safe (review #92).
  if (typeof res === 'number') {
    await refundQuota(env.DB, 'goong', [d, m]);
    return REFUSED.has(res) ? 'busy' : null;
  }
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
