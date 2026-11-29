import type { Place } from '../../types/trip';
import { isGoogleMapsUrl, isShortMapsUrl, parseGoogleMapsUrl } from '../maps';
import { clean } from './text';

/** Same cap as tripSchema's `link` / `mapsUrl`. */
export const MAX_LINK = 2000;

/** Candidate URLs in free text; trailing punctuation is trimmed in `cleanUrl`. */
const URL_G = /https?:\/\/[^\s<>"'`]+/gi;

/**
 * A URL safe to store and to put in an href: http(s) only, a dotted host, ≤ 2000 chars.
 * Anything else — javascript:, data:, a bare word — is null. Google hosts are upgraded to
 * https (Google redirects http anyway, and the maps parser only trusts https).
 */
export function cleanUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim().replace(/[),.;:!?\]}>]+$/, '');
  if (!/^https?:\/\//i.test(t) || t.length > MAX_LINK) return null;
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname.includes('.') || url.username || url.password) return null;
  if (url.protocol === 'http:' && /(^|\.)(google\.[a-z.]+|goo\.gl)$/i.test(url.hostname))
    url.protocol = 'https:';
  const out = url.toString();
  return out.length <= MAX_LINK ? out : null;
}

/** Google Maps link: long (google.com/maps, maps.google.*) or short (maps.app.goo.gl, goo.gl/maps). */
export const isMapsLink = (url: string) => isGoogleMapsUrl(url) || isShortMapsUrl(url);

/** Short link: coordinates only after following the redirect (server-side, on request). */
export const isShortMapsLink = (url: string) => isShortMapsUrl(url);

/** Private-use placeholder for a removed URL (never appears in real sheet text). */
const CUT = String.fromCharCode(0xe000);
const CUT_AND_SEPARATORS = new RegExp(`[ \\t,;–|-]*${CUT}[ \\t,;–|]*`, 'g');

/**
 * All valid URLs in a text, and the text without the ones `remove` selects (default: all),
 * separators tidied. Unusable "URLs" are left in the text untouched.
 */
export function takeUrls(
  text: string | undefined,
  remove: (url: string) => boolean = () => true,
): { urls: string[]; rest: string } {
  if (!text) return { urls: [], rest: '' };
  const urls: string[] = [];
  const rest = text.replace(URL_G, (m) => {
    const u = cleanUrl(m);
    if (!u) return m;
    urls.push(u);
    return remove(u) ? CUT : m;
  });
  return {
    urls,
    // Only the separators right next to a removed URL go ("An House - https://…",
    // "Bản đồ: https://…"); a note's own "- tôm nướng" bullets stay.
    rest: rest
      .replace(CUT_AND_SEPARATORS, ' ')
      .replace(/:\s*(?=\n|$)/g, '')
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{2,}/g, '\n')
      .trim(),
  };
}

/** First Google Maps link wins over any other link (a booking page, a review). */
export const pickLink = (urls: string[]): string | undefined => urls.find(isMapsLink) ?? urls[0];

/**
 * A Place when the maps link carries coordinates (`!3d…!4d…`, `?q=lat,lng`, `/@lat,lng`,
 * `/place/lat,lng`); latitude/longitude ranges are checked by the parser. The name is the
 * sheet's own place text first — the URL's `/place/<name>` only when the sheet has none.
 */
export function placeFromLink(
  url: string | undefined,
  name: string,
  fallback = '',
): Place | undefined {
  if (!url || !isGoogleMapsUrl(url)) return undefined;
  const p = parseGoogleMapsUrl(url);
  if (!p) return undefined;
  return {
    name: (
      clean(name) ||
      p.name ||
      clean(fallback) ||
      `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`
    ).slice(0, 500),
    lat: p.lat,
    lng: p.lng,
    mapsUrl: url,
  };
}
