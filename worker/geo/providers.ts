/**
 * Vietnamese geocoders for /geo/resolve (issue #91). VietMap first: good with addresses,
 * and its Trial stops itself at 500 a day. Goong after it, for names, and only when
 * VietMap is not sure: it bills after its credit, so it is capped here. Each adapter
 * answers with the same Place[] as Photon, so the matching rules in mapsQuery.ts stay put.
 */
import type { Place } from '../../src/types/trip';

/** 'skip' = not asked (no key, no database, quota spent); null = asked, NOT answered. */
export type Answer = Place[] | 'skip' | null;
type Env = { DB?: D1Database; VIETMAP_API_KEY?: string; GOONG_API_KEY?: string };

/** Goong's free credit covers ~28,500 lookups; these caps keep it under ~1.75 USD a month. */
export const GOONG_DAILY_CAP = 17;
export const GOONG_MONTHLY_CAP = 500;

const day = () => new Date().toISOString().slice(0, 10);
const month = () => day().slice(0, 7);

/** Count one use in `period`; false when that period's cap is already reached. */
async function takeQuota(db: D1Database, provider: string, period: string, cap: number) {
  const r = await db
    .prepare(
      'INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, 1) ON CONFLICT (provider, period) DO UPDATE SET used = used + 1 WHERE used < ?',
    )
    .bind(provider, period, cap)
    .run();
  return r.meta.changes === 1;
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(url, { signal });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

type VietmapHit = { ref_id?: string };
type VietmapPlace = {
  name?: string;
  display?: string;
  lat?: number | string;
  lng?: number | string;
};

/** VietMap search, then the place of its top hit (one extra call, so only the top one). */
export async function vietmapPlaces(
  query: string,
  env: Env,
  signal: AbortSignal | null,
): Promise<Answer> {
  if (!env.VIETMAP_API_KEY || !env.DB) return 'skip';
  if (!signal) return null;
  await takeQuota(env.DB, 'vietmap', day(), Number.MAX_SAFE_INTEGER);
  const key = encodeURIComponent(env.VIETMAP_API_KEY);
  const hits = await getJson<VietmapHit[]>(
    `https://maps.vietmap.vn/api/search/v4?apikey=${key}&text=${encodeURIComponent(query)}`,
    signal,
  );
  if (!hits) return null;
  const top = hits.find((h) => h.ref_id);
  if (!top?.ref_id) return [];
  const p = await getJson<VietmapPlace>(
    `https://maps.vietmap.vn/api/place/v4?apikey=${key}&refid=${encodeURIComponent(top.ref_id)}`,
    signal,
  );
  if (!p) return null;
  return p.lat == null || p.lng == null
    ? []
    : [{ name: p.name || p.display || query, lat: +p.lat, lng: +p.lng, address: p.display }];
}

type GoongHit = {
  name?: string;
  formatted_address?: string;
  geometry?: { location?: { lat: number; lng: number } };
};

/** Goong forward geocoding: one request per lookup, counted against both caps first. */
export async function goongPlaces(
  query: string,
  env: Env,
  signal: AbortSignal | null,
): Promise<Answer> {
  if (!env.GOONG_API_KEY || !env.DB) return 'skip';
  if (!signal) return null;
  // The day count may run one ahead when the month cap refuses: the safe side.
  const allowed =
    (await takeQuota(env.DB, 'goong', day(), GOONG_DAILY_CAP)) &&
    (await takeQuota(env.DB, 'goong', month(), GOONG_MONTHLY_CAP));
  if (!allowed) return 'skip';
  const res = await getJson<{ results?: GoongHit[] }>(
    `https://rsapi.goong.io/geocode?address=${encodeURIComponent(query)}&api_key=${encodeURIComponent(env.GOONG_API_KEY)}`,
    signal,
  );
  if (!res) return null;
  return (res.results ?? [])
    .filter((r) => r.geometry?.location)
    .map((r) => ({
      name: r.name || r.formatted_address || query,
      lat: r.geometry!.location!.lat,
      lng: r.geometry!.location!.lng,
      address: r.formatted_address,
    }));
}
