import type { Place } from '../types/trip';
import { isGoogleMapsUrl, parseGoogleMapsUrl, placeNameFromGoogleUrl } from './maps';

/**
 * Issue #2: Google's share links now resolve to `maps.google.com/?q=<name, address>&ftid=…`
 * — a name and a text address, no coordinates (no `!3d!4d`, no `@lat,lng`). The text is
 * all there is to locate the place by (`ftid` is an internal id with no public API, and
 * the page HTML carries no coordinates of the place: its `staticmap?center=` is the
 * VIEWER's IP location). Pure helpers, shared by the Worker (/api/geo/resolve) and tests.
 */

/**
 * The `?q=` / `query=` text of a Google Maps link when it is a name/address, not "lat,lng";
 * else the name of a `/place/<name>` link that carries no coordinates (PR #96 review: such
 * a link was located by its page pin only, never by its name).
 */
export function mapsTextQuery(input: string): string | null {
  if (!isGoogleMapsUrl(input)) return null;
  const url = new URL(input.trim());
  for (const key of ['q', 'query']) {
    const v = url.searchParams.get(key)?.replace(/\s+/g, ' ').trim();
    if (v && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(v)) return v.slice(0, 300);
  }
  // A link with coordinates needs no search; its path name is only a label then.
  if (parseGoogleMapsUrl(input)) return null;
  return placeNameFromGoogleUrl(input)?.replace(/\s+/g, ' ').slice(0, 300) || null;
}

export type MapsQuery = {
  /** The place's own name: the first comma part ("Win Villa Coffee"). */
  name: string;
  /** The rest, as typed by Google ("5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng"). */
  address: string;
  /** Street part without the house number ("Khe Sanh"), when the address starts with one. */
  street?: string;
  /** House number + street as Google wrote it ("5 Khe Sanh"), when there is a number. */
  streetAddress?: string;
  /** Place-name words of the address ("Xuân Hương", "Đà Lạt", "Lâm Đồng"). */
  localities: string[];
};

export function splitMapsQuery(q: string): MapsQuery {
  const parts = q
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const name = parts[0] ?? q.trim();
  const rest = parts.slice(1);
  const streetPart = rest[0] && /^\d+[a-z]?(\/\d+)?\s+\S/i.test(rest[0]) ? rest[0] : undefined;
  const street = streetPart?.replace(/^\d+[a-z]?(\/\d+)?\s+/i, '').trim();
  // "Xuân Hương - Đà Lạt" is commune - city in Google's Vietnamese addresses.
  const localities = (streetPart ? rest.slice(1) : rest)
    .flatMap((p) => p.split(/\s+-\s+/))
    .map((p) => p.trim())
    .filter((p) => p && !/^\d+$/.test(p) && !/^(việt nam|vietnam)$/i.test(p));
  return {
    name,
    address: rest.join(', '),
    street,
    ...(streetPart ? { streetAddress: streetPart } : {}),
    localities,
  };
}

export type QueryKind = 'address' | 'name';

/**
 * Photon queries to try, most specific first. The whole Google string returns nothing
 * (Photon does not take a full Vietnamese address), so the address goes first as
 * "house number street, town" — the most specific thing the link holds (issue #59: a
 * name like "Meek Home" alone only finds other homestays). Then name + town and name
 * alone. No bare "street, town" query any more: the address query already returns the
 * street when OSM lacks the number (real data 07/12/2026), and a 4th call did not fit the
 * time budget (PR #60 review). Duplicates dropped.
 */
export function queryVariants(q: MapsQuery): { text: string; kind: QueryKind }[] {
  const town = q.localities.at(-2) ?? q.localities.at(-1); // "Đà Lạt" before the province
  const list: { text: string | undefined; kind: QueryKind }[] = [
    { text: q.streetAddress && town ? `${q.streetAddress}, ${town}` : undefined, kind: 'address' },
    { text: town ? `${q.name} ${town}` : undefined, kind: 'name' },
    { text: q.name, kind: 'name' },
  ];
  const seen = new Set<string>();
  return list.filter((v): v is { text: string; kind: QueryKind } => {
    if (!v.text || v.text.length < 2 || seen.has(v.text)) return false;
    seen.add(v.text);
    return true;
  });
}

/** Lower-case, no Vietnamese diacritics, single spaces — for loose comparisons. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Numbered units ("Phường 1", "Quận 3", "Xã 2"…) exist in many provinces: no proof of where. */
const NUMBERED_UNIT = /^(phuong|quan|xa|huyen|thi tran|khu pho|to|ap)\s+\d+[a-z]?$/;

/**
 * Towns that pin the link down: commune and city, NOT the province — "Lâm Đồng" would
 * accept a Khe Sanh street in Bảo Lộc as if in Đà Lạt (review PR #31). The province is
 * used only when it is the one place-name there is. Numbered units are dropped: "Phường 1"
 * is in Đà Lạt and in a dozen other cities (second review of PR #31).
 */
export function linkTowns(q: MapsQuery): string[] {
  const list = q.localities.length >= 2 ? q.localities.slice(0, -1) : q.localities;
  return list.map(fold).filter((t) => t.length >= 3 && !NUMBERED_UNIT.test(t));
}

/** Whole-word containment on folded text: "phuong 10" does NOT contain "phuong 1". */
export function hasWords(haystack: string, needle: string): boolean {
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Photon's name holds the link's whole name; or the reverse, only for a 2+ word name (a
 * lone "cafe" inside "Cafe Tùng" proves nothing).
 */
export function sameName(q: MapsQuery, c: Place): boolean {
  const name = fold(q.name);
  const cName = fold(c.name);
  if (name.length >= 3 && cName.includes(name)) return true;
  return cName.includes(' ') && name.includes(cName);
}

/**
 * The candidate that is clearly the linked place, or null when unsure (→ suggestions).
 * Sure = it lies in one of the link's towns (linkTowns), on the link's street when the link
 * names one, AND either
 *   - its name holds the link's name (or the reverse, for a 2+ word name), or
 *   - the link has a street and this is on it (OSM often has the building without its name
 *     — the issue's own example: "Win Villa Coffee" is an unnamed feature on Khe Sanh).
 * A same name ELSEWHERE is never sure: chains (review PR #31, real Photon data 03/12/2026) —
 * "Highlands Coffee Đà Lạt" gave branches in Hà Nội / Bắc Ninh / TP.HCM, and on another
 * try a Đà Lạt branch on ANOTHER street (Hai Bà Trưng for a link on Ba Tháng Hai). A link
 * without any place-name cannot be confirmed at all → suggestions only. Neither can two
 * different candidates that both fit (two branches in one town, no street to choose by).
 * Pass only results of NAME queries: a street-only search finds the street itself, which
 * would pass the street rule while being no more than "somewhere on Khe Sanh".
 */
export function confidentMatch(q: MapsQuery, candidates: readonly Place[]): Place | null {
  const street = q.street ? fold(q.street) : undefined;
  const towns = linkTowns(q);
  if (towns.length === 0) return null;
  const matches = candidates.filter((c) => {
    const where = fold(`${c.name} ${c.address ?? ''}`);
    if (!towns.some((t) => hasWords(where, t))) return false; // same name elsewhere ≠ this place
    // The link names a street: another street is another branch of the same chain.
    if (street && !hasWords(where, street)) return false;
    if (sameName(q, c)) return true;
    return !!street; // on the link's street (checked above), name or not
  });
  // Two different places fit (two branches in the same town, no street to tell them
  // apart): not sure — the user picks (second review of PR #31).
  const distinct = new Set(matches.map((c) => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`));
  return distinct.size === 1 ? matches[0]! : null;
}

/**
 * The point of an ADDRESS query that is exactly the link's address — house number AND
 * street, in one of the link's towns — or null. The street alone is never enough here:
 * Photon answers "44 Khe Sanh, Đà Lạt" with the whole street when OSM has no number 44
 * (real data 07/12/2026, issue #59), and that is "somewhere on Khe Sanh", not the place.
 * Checked against the ADDRESS only: a POI named "Homestay 44" on Khe Sanh would otherwise
 * read "homestay 44 khe sanh" and pass as number 44 (PR #60 review).
 */
export function addressMatch(q: MapsQuery, candidates: readonly Place[]): Place | null {
  if (!q.streetAddress) return null;
  const towns = linkTowns(q);
  if (towns.length === 0) return null;
  const at = fold(glueHouseNumber(q.streetAddress));
  const matches = candidates.filter((c) => {
    const where = fold(glueHouseNumber(c.address ?? ''));
    return hasWords(where, at) && towns.some((t) => hasWords(where, t));
  });
  const distinct = new Set(matches.map((c) => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`));
  return distinct.size === 1 ? matches[0]! : null;
}

/**
 * Keep an alley number in one piece before fold() turns "/" into a space: "5/12 Khe Sanh"
 * → "5x12 khe sanh", so it no longer holds " 12 khe sanh " — house 5 in alley 12 is not
 * house 12 (PR #60 review).
 */
function glueHouseNumber(s: string): string {
  return s.replace(/(\d)\s*[/-]\s*(?=\d)/g, '$1x');
}

/**
 * Which search results are worth offering when nothing is sure (issue #59): a place with
 * the link's name (a chain's other branches included — the user decides), or one on the
 * link's street inside the link's town (the street itself: "near here, pin it exactly").
 * In the link's town, a name sharing a distinctive word also counts — OSM and Google spell
 * names differently ("Tùng Cafe" for "Cà Phê Tùng", PR #60 review).
 * Anything else — "Meek Home" answered with other Đà Lạt homestays — is not this place,
 * and offering it invites a wrong pick.
 */
export function isRelevant(q: MapsQuery, c: Place): boolean {
  const name = fold(q.name);
  const cName = fold(c.name);
  // The link's whole name, as whole words ("hoa" is not in "khoa homestay"), anywhere —
  // a chain's other branches are the user's call (PR #60 review).
  // …but a name of kind words only ("Home", "Coffee House") is in every city: then only in
  // the link's town, below.
  const named = name.length >= 3 && hasWords(cName, name);
  if (named && nameWords(q.name).length > 0) return true;
  const where = fold(`${c.name} ${c.address ?? ''}`);
  // No town to check against (e.g. only "Phường 1"): a street name like Trần Hưng Đạo is
  // in every city — not evidence of anything (PR #60 review).
  if (!linkTowns(q).some((t) => hasWords(where, t))) return false;
  if (named) return true;
  if (q.street && hasWords(where, fold(q.street))) return true;
  // The town's own words ("lat" of "Đà Lạt") are in half the names there: not distinctive.
  const townWords = new Set(linkTowns(q).flatMap((t) => t.split(' ')));
  const own = new Set(nameWords(c.name));
  return nameWords(q.name).some((w) => own.has(w) && !townWords.has(w));
}

/** Words that tell nothing about WHICH place it is: the kind of place, not its name. */
const GENERIC_WORDS = new Set(
  'cafe coffee phe quan nha hang homestay home house hotel khach san resort villa motel hostel tiem shop store restaurant bar the and'.split(
    ' ',
  ),
);

/** Distinctive words of a name ("Cà Phê Tùng" → ["tung"]), 3+ letters, kinds dropped. */
function nameWords(name: string): string[] {
  return fold(name)
    .split(' ')
    .filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w));
}
