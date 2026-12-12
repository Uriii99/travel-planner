import type { Place } from '../types/trip';

const BASE = 'https://www.google.com/maps';
/** Google Maps accepts up to 9 waypoints between origin and destination in a URL. */
export const MAX_WAYPOINTS = 9;

const coords = (p: Pick<Place, 'lat' | 'lng'>) => `${p.lat},${p.lng}`;

/** A Google Maps link whose pin was set on our map — moved after it was saved, or pinned by
 *  hand ('click') when the link could not be located: the link still opens Google's original
 *  spot, not the point on our map (PR #96, owner's option c). Same rule as pinMapsUrl. */
export const opensOriginalSpot = (p: Place): boolean => !!p.mapsUrl && !!p.pin;

/** A Google Maps URL for the pin itself: a link place whose pin was set or moved on our map
 *  (`pin` 'moved', or 'click' = pinned by hand, the link could not be located) is opened at
 *  that point by coordinates, not by its Google link (PR #96 review). */
export const pinMapsUrl = (p: Place): string =>
  googleMapsUrl(p.mapsUrl && p.pin ? { ...p, mapsUrl: undefined } : p);

/** Text of a "Google Maps" link to a place: says when it opens the original spot. */
export const googleMapsLabel = (p: Place): string =>
  opensOriginalSpot(p) ? 'Google Maps (vị trí gốc)' : 'Google Maps';

function hasCoords(p: Place): boolean {
  return Number.isFinite(p.lat) && Number.isFinite(p.lng);
}

export function googleMapsUrl(place: Place): string {
  if (place.mapsUrl) return place.mapsUrl;
  const query = hasCoords(place)
    ? coords(place)
    : [place.name, place.address].filter(Boolean).join(', ');
  return `${BASE}/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function directionsUrl(place: Place): string {
  const destination = hasCoords(place) ? coords(place) : place.name;
  return `${BASE}/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/**
 * Directions links visiting all places in order. Long days are split into several links;
 * each link starts where the previous one ended.
 */
export function dayRouteUrls(places: Place[]): string[] {
  const pts = places.filter(hasCoords);
  if (pts.length === 0) return [];
  // One place: the pin itself, like the multi-stop route (coordinates) — PR #96 review.
  if (pts.length === 1) return [pinMapsUrl(pts[0]!)];
  const perLink = MAX_WAYPOINTS + 2;
  const urls: string[] = [];
  for (let i = 0; i < pts.length - 1; i += perLink - 1) {
    const leg = pts.slice(i, i + perLink);
    const params = new URLSearchParams({
      api: '1',
      origin: coords(leg[0]!),
      destination: coords(leg.at(-1)!),
      travelmode: 'driving',
    });
    const waypoints = leg.slice(1, -1).map(coords).join('|');
    if (waypoints) params.set('waypoints', waypoints);
    urls.push(`${BASE}/dir/?${params.toString()}`);
  }
  return urls;
}

/** google.com, google.com.vn, google.co.uk, google.de… with optional www./maps. — nothing after. */
const GOOGLE_HOST = /^(www\.|maps\.)?google\.((com|co)\.[a-z]{2}|[a-z]{2,3})$/;

function parseUrl(input: string): URL | null {
  try {
    return new URL(input.trim());
  } catch {
    return null;
  }
}

export function isShortMapsUrl(input: string): boolean {
  const url = parseUrl(input);
  if (!url || url.protocol !== 'https:') return false;
  // goo.gl is a general shortener; only its /maps links are Google Maps.
  return (
    url.hostname === 'maps.app.goo.gl' ||
    (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps/'))
  );
}

export function isGoogleMapsUrl(input: string): boolean {
  const url = parseUrl(input);
  return (
    !!url &&
    url.protocol === 'https:' &&
    GOOGLE_HOST.test(url.hostname) &&
    (url.pathname.startsWith('/maps') || url.hostname.startsWith('maps.'))
  );
}

const validLatLng = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Pins of a place page this close are one pin (the old 4-decimal cell was ~11 m). */
const ONE_PIN_M = 12;

/** Distance in metres between two nearby points (equirectangular: plenty for ≤ 1 km). */
export function metresApart(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

const LATLNG = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

/** The name a place link carries in its path (`/place/<name>`), decoded; null when none. */
export function placeNameFromGoogleUrl(input: string): string | null {
  if (!isGoogleMapsUrl(input)) return null;
  // Segment first, decode after: an encoded "/" in the name ("34%2F2 Lý Thường Kiệt") must
  // not become a path separator and cut the name short (review phase-9).
  const raw = /\/place\/([^/]+)/.exec(new URL(input.trim()).pathname)?.[1];
  const clean = raw && safeDecode(raw.replace(/\+/g, ' ')).trim();
  return clean && !LATLNG.test(clean) ? clean : null;
}

/**
 * Exact coordinates of a place from the HTML of its Google Maps page, when the URL itself
 * carries none (a link that only names the place). Only the place pin is read — the
 * `!3d<lat>!4d<lng>` pair the page embeds — never the map viewport centre, which is not the
 * place. null when the page has no valid pin.
 */
export function coordsFromPlaceHtml(
  html: string,
  placeId?: string | null,
): { lat: number; lng: number } | null {
  const PIN = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g;
  const valid = [...html.matchAll(PIN)]
    .map((m) => ({ lat: +m[1]!, lng: +m[2]! }))
    .filter((p) => validLatLng(p.lat, p.lng));
  // The page also embeds pins of OTHER places (nearby, "people also search for"), so the
  // first pin is not necessarily this one (review phase-9). The pin right after the place's
  // own id (`!1s0x…:0x…`) is; without that anchor, accept only a page with ONE place pin
  // (same spot to ~10 m) — several distinct pins → null, and the caller's text search runs.
  // Every mention of the id is tried: the first may be a link/meta tag with no pin after it
  // (review phase-9).
  const own = placeId ? ownPinFromPlaceHtml(html, placeId) : null;
  if (own) return own;
  // By distance, not rounded cells: two mentions a few metres apart may sit either side of a
  // cell boundary (review #92's rule, PR #96 review).
  const first = valid[0];
  return first && valid.every((p) => metresApart(first, p) <= ONE_PIN_M) ? first : null;
}

/**
 * The pin right after the place's own id (`!1s0x…:0x…`) on its page — the only pin that is
 * surely this place. A lone pin on a page without that anchor may be Google's top hit for
 * the name, another branch (PR #96 review). Every mention of the id is tried.
 */
export function ownPinFromPlaceHtml(
  html: string,
  placeId: string,
): { lat: number; lng: number } | null {
  // Hex case may differ between the link and the page (PR #96 review): matched ignoring case.
  const id = new RegExp(placeId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  for (const m of html.matchAll(id)) {
    const end = m.index + m[0].length;
    const own = /^[^"\]]{0,80}?!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(
      html.slice(end, end + 200),
    );
    if (own && validLatLng(+own[1]!, +own[2]!)) return { lat: +own[1]!, lng: +own[2]! };
  }
  return null;
}

/** The place's own id in a Google Maps link (`!1s0x…:0x…`), used to find its pin. */
export function placeIdFromGoogleUrl(input: string): string | null {
  return /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i.exec(safeDecode(input))?.[1] ?? null;
}

/** Hosts a place page may be read from (SSRF guard): Google Maps, and its short links. */
export function isMapsPageHost(hostname: string): boolean {
  return GOOGLE_HOST.test(hostname) || hostname === 'maps.app.goo.gl' || hostname === 'goo.gl';
}

/** Extract coordinates (and a name when present) from a full Google Maps URL. */
export function parseGoogleMapsUrl(
  input: string,
): { lat: number; lng: number; name?: string } | null {
  if (!isGoogleMapsUrl(input)) return null;
  const url = new URL(input.trim());
  const path = safeDecode(url.pathname);
  const name = /\/place\/([^/]+)/.exec(path)?.[1]?.replace(/\+/g, ' ').trim();
  const withName = (lat: number, lng: number) =>
    name && !LATLNG.test(name) ? { lat, lng, name } : { lat, lng };

  // Exact pin of a place: ...!3d<lat>!4d<lng>
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(path + url.search);
  if (pin && validLatLng(+pin[1]!, +pin[2]!)) return withName(+pin[1]!, +pin[2]!);

  for (const key of ['q', 'query', 'destination', 'll']) {
    const m = LATLNG.exec(url.searchParams.get(key) ?? '');
    if (m && validLatLng(+m[1]!, +m[2]!)) return withName(+m[1]!, +m[2]!);
  }

  const place = /\/place\/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(path);
  if (place && validLatLng(+place[1]!, +place[2]!)) return { lat: +place[1]!, lng: +place[2]! };

  // Map viewport centre: /@<lat>,<lng>,<zoom>z
  const view = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(path);
  if (view && validLatLng(+view[1]!, +view[2]!)) return withName(+view[1]!, +view[2]!);

  return null;
}
