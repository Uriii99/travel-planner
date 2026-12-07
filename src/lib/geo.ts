import type { GeoResolveResponse } from '../types/api';
import type { Place } from '../types/trip';
import { isGoogleMapsUrl, isShortMapsUrl, parseGoogleMapsUrl } from './maps';

const PHOTON = 'https://photon.komoot.io';
/** Vietnam bounding box (minLon,minLat,maxLon,maxLat). */
export const VN_BBOX = '102.14,8.18,109.46,23.39';
export const SEARCH_LIMIT = 5;

/**
 * Photon only supports lang=default|en|de|fr (vi returns 400). "default" gives the local
 * OSM names, which are Vietnamese for places in Vietnam.
 */
export function photonSearchUrl(query: string): string {
  const params = new URLSearchParams({
    q: query.trim(),
    limit: String(SEARCH_LIMIT),
    lang: 'default',
    bbox: VN_BBOX,
  });
  return `${PHOTON}/api/?${params.toString()}`;
}

export function photonReverseUrl(lat: number, lng: number): string {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    limit: '1',
    lang: 'default',
  });
  return `${PHOTON}/reverse?${params.toString()}`;
}

type PhotonProps = Record<string, unknown>;
type PhotonFeature = { geometry?: { coordinates?: unknown }; properties?: PhotonProps } | null;
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

const COMMUNE_PREFIX = /^(phường|xã|đặc khu)\s/i;

/**
 * Address in Vietnam's two-level administration (from 1/7/2025): street, commune
 * (phường/xã/đặc khu), province. OSM still carries some pre-2025 cities (e.g. "Đà Lạt")
 * in `city`; they are no longer administrative units, so when a commune is known the
 * address goes straight to the province. Without a commune, the county/city is kept as
 * the best locality there is, so results stay distinguishable.
 */
export function photonAddress(p: PhotonProps): string | undefined {
  const street = [str(p.housenumber), str(p.street)].filter(Boolean).join(' ');
  const county = str(p.county);
  const province = str(p.state) ?? str(p.city);
  const commune = county && COMMUNE_PREFIX.test(county) ? county : str(p.district);
  const locality = commune ?? county ?? str(p.city);
  const parts = [street, locality, province];
  const unique = parts.filter((x, i): x is string => !!x && parts.indexOf(x) === i);
  return unique.length ? unique.join(', ') : undefined;
}

/** Places from a Photon GeoJSON response; malformed features are skipped. */
export function placesFromPhoton(json: unknown): Place[] {
  const features = (json as { features?: unknown })?.features;
  if (!Array.isArray(features)) return [];
  const places: Place[] = [];
  const seen = new Set<string>();
  for (const f of features as PhotonFeature[]) {
    const coords = f?.geometry?.coordinates;
    const props: PhotonProps = f?.properties ?? {};
    if (!Array.isArray(coords)) continue;
    // Vietnam's bbox necessarily covers Laos/Cambodia/eastern Thailand, so foreign
    // results leak through the bbox filter; drop anything Photon marks as another country.
    const countrycode = str(props.countrycode);
    if (countrycode && countrycode !== 'VN') continue;
    const [lng, lat] = coords;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const address = photonAddress(props);
    const name = str(props.name) ?? str(props.street) ?? address;
    if (!name) continue;
    const key = `${name}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    places.push({ name, lat, lng, ...(address && address !== name ? { address } : {}) });
  }
  return places;
}

/** A Place for a pasted Google Maps link; the link itself is kept for opening Google Maps. */
export function placeFromMapsUrl(
  resolvedUrl: string,
  originalUrl: string,
  fallbackName: string,
): Place | null {
  const parsed = parseGoogleMapsUrl(resolvedUrl);
  if (!parsed) return null;
  return {
    name: parsed.name ?? fallbackName,
    lat: parsed.lat,
    lng: parsed.lng,
    mapsUrl: originalUrl.trim(),
  };
}

/** Error whose message is meant for the user (Vietnamese). */
export class GeoError extends Error {}

export const looksLikeUrl = (input: string) => /^\s*https?:\/\//i.test(input);

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Place[]> {
  const res = await fetch(photonSearchUrl(query), { signal });
  if (!res.ok) throw new GeoError('Không tìm được địa điểm, thử lại sau');
  return placesFromPhoton(await res.json());
}

export async function reversePlace(
  lat: number,
  lng: number,
  signal: AbortSignal,
): Promise<Place | null> {
  const res = await fetch(photonReverseUrl(lat, lng), { signal });
  if (!res.ok) return null;
  return placesFromPhoton(await res.json())[0] ?? null;
}

/**
 * What a pasted Google Maps link gives: the place, or — for a link that only NAMES the
 * place (issue #2: `?q=<name, address>`, no coordinates) and no sure match — places to
 * choose from (maybe none) plus the name to search for and the link's address (may be
 * "", issue #59). Every Place carries the link the user pasted as `mapsUrl`, so
 * "Google Maps" / "Chỉ đường" open exactly that place.
 */
export type MapsLinkResult =
  | { place: Place }
  // `partial`: Photon did not answer every lookup (down / slow) — an empty list is not
  // "cannot be located", a retry may find it (PR #60 review).
  | { candidates: Place[]; query: string; address: string; partial?: boolean };

/** What to say when Photon did not answer and nothing was found. */
export const PHOTON_SLOW_MSG =
  'Chưa tra được vị trí — dịch vụ bản đồ đang chậm, thử lại sau ít phút';

/**
 * Photon did not answer every lookup but some suggestions came back: the best match may
 * be missing (PR #60 review). Such an answer is cached ~10 min — hence "sau ít phút".
 */
export const PHOTON_PARTIAL_NOTE =
  'Dịch vụ bản đồ đang chậm nên có thể còn thiếu gợi ý — thử lại sau ít phút.';

/** Turn a pasted Google Maps link (long or maps.app.goo.gl) into a Place or suggestions.
 *  Throws a Vietnamese GeoError only when the link itself cannot be used. */
export async function placeFromMapsLink(
  input: string,
  fallbackName: string,
  signal: AbortSignal,
): Promise<MapsLinkResult> {
  const url = input.trim();
  if (isGoogleMapsUrl(url)) {
    // Coordinates in the link: no network at all.
    const place = placeFromMapsUrl(url, url, fallbackName);
    if (place) return { place };
  } else if (!isShortMapsUrl(url)) {
    throw new GeoError('Không phải link Google Maps');
  }
  // A short link to follow, or a long one that only names the place: one call — the
  // Worker follows the redirect and looks the name up (cached per link).
  const res = await fetch(`/api/geo/resolve?url=${encodeURIComponent(url)}`, { signal });
  const data = (await res.json().catch(() => null)) as GeoResolveResponse | null;
  if (!res.ok || !data || !('url' in data)) throw new GeoError('Không mở được link này');
  const fromUrl = placeFromMapsUrl(data.url, url, fallbackName);
  if (fromUrl) return { place: fromUrl };
  if (data.place) return { place: { ...data.place, mapsUrl: url } };
  // No coordinates AND no place name in the link (e.g. https://www.google.com/maps): there
  // is nothing to look for — say so instead of searching the activity's own title.
  if (!data.candidates || !data.query)
    throw new GeoError(
      'Link này không có tên hay tọa độ của địa điểm — mở địa điểm trên Google Maps rồi bấm Chia sẻ.',
    );
  // Photon did not answer (down / too slow): said so by the caller ("thử lại sau"), but
  // still a result — pinning the link on the map needs no Photon (PR #60 review).
  return {
    candidates: data.candidates.map((p) => ({ ...p, mapsUrl: url })),
    query: data.query,
    address: data.address ?? '',
    ...(data.partial ? { partial: true } : {}),
  };
}
