import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GeoError,
  looksLikeUrl,
  placeFromMapsLink,
  photonAddress,
  photonReverseUrl,
  photonSearchUrl,
  placeFromMapsUrl,
  placesFromPhoton,
} from './geo';
import {
  confidentMatch,
  fold,
  hasWords,
  linkTowns,
  mapsTextQuery,
  queryVariants,
  splitMapsQuery,
} from './mapsQuery';

const feature = (props: Record<string, unknown>, coords: unknown = [108.4487, 11.9451]) => ({
  type: 'Feature',
  properties: props,
  geometry: { type: 'Point', coordinates: coords },
});

describe('photon urls', () => {
  it('searches within Vietnam with a supported language', () => {
    const url = new URL(photonSearchUrl('  hồ xuân hương '));
    expect(url.origin + url.pathname).toBe('https://photon.komoot.io/api/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'hồ xuân hương',
      limit: '5',
      lang: 'default',
      bbox: '102.14,8.18,109.46,23.39',
    });
  });

  it('builds a reverse lookup', () => {
    expect(photonReverseUrl(11.94, 108.44)).toBe(
      'https://photon.komoot.io/reverse?lat=11.94&lon=108.44&limit=1&lang=default',
    );
  });
});

describe('placesFromPhoton', () => {
  it('maps features to places with lat/lng swapped from GeoJSON order', () => {
    const json = {
      features: [
        // Real Photon payload (Nov 2026): mixes the old city with the new ward.
        feature({
          name: 'Hồ Xuân Hương',
          district: 'Xuân Hương',
          city: 'Đà Lạt',
          county: 'Phường Xuân Hương - Đà Lạt',
          state: 'Lâm Đồng',
        }),
      ],
    };
    expect(placesFromPhoton(json)).toEqual([
      {
        name: 'Hồ Xuân Hương',
        lat: 11.9451,
        lng: 108.4487,
        address: 'Phường Xuân Hương - Đà Lạt, Lâm Đồng',
      },
    ]);
  });

  it('drops results in other countries that leak through the Vietnam bbox', () => {
    const json = {
      features: [
        feature({ name: 'Berlin bar', countrycode: 'TH', state: 'Chiang Mai' }),
        feature({ name: 'Hồ Xuân Hương', countrycode: 'VN', state: 'Lâm Đồng' }),
        feature({ name: 'Không rõ nước', state: 'Lâm Đồng' }),
      ],
    };
    expect(placesFromPhoton(json).map((p) => p.name)).toEqual(['Hồ Xuân Hương', 'Không rõ nước']);
  });

  it('falls back to the street name and skips broken or duplicate features', () => {
    const json = {
      features: [
        feature({ street: 'Trần Phú', city: 'Nha Trang' }, [109.2, 12.2]),
        feature({ street: 'Trần Phú', city: 'Nha Trang' }, [109.2, 12.2]),
        feature({ name: 'x' }, ['a', 'b']),
        feature({ name: 'y' }, null),
        feature({}, [1, 2]),
        null,
      ],
    };
    expect(placesFromPhoton(json)).toEqual([
      { name: 'Trần Phú', lat: 12.2, lng: 109.2, address: 'Trần Phú, Nha Trang' },
    ]);
  });

  it('returns nothing for unexpected payloads', () => {
    expect(placesFromPhoton(null)).toEqual([]);
    expect(placesFromPhoton({ features: 'no' })).toEqual([]);
  });
});

describe('photonAddress', () => {
  it('joins house number and street and drops repeats', () => {
    expect(photonAddress({ housenumber: '12', street: 'Lê Lợi', city: 'Huế', state: 'Huế' })).toBe(
      '12 Lê Lợi, Huế',
    );
    expect(photonAddress({})).toBeUndefined();
  });

  it('uses the two-level administration: commune then province, no pre-2025 city', () => {
    // Đà Lạt is no longer a unit: ward + province only
    expect(photonAddress({ district: 'Xuân Hương', city: 'Đà Lạt', state: 'Lâm Đồng' })).toBe(
      'Xuân Hương, Lâm Đồng',
    );
    // Hội An now belongs to Đà Nẵng (city given, no state)
    expect(photonAddress({ district: 'Hội An', city: 'Đà Nẵng' })).toBe('Hội An, Đà Nẵng');
    expect(
      photonAddress({
        street: 'Công trường Quách Thị Trang',
        locality: 'Khu phố 1',
        district: 'Bến Thành',
        city: 'Thành phố Hồ Chí Minh',
      }),
    ).toBe('Công trường Quách Thị Trang, Bến Thành, Thành phố Hồ Chí Minh');
  });

  it('keeps the best locality when there is no commune', () => {
    expect(photonAddress({ street: 'Trần Phú', city: 'Nha Trang', state: 'Khánh Hòa' })).toBe(
      'Trần Phú, Nha Trang, Khánh Hòa',
    );
    expect(photonAddress({ county: 'Côn Đảo' })).toBe('Côn Đảo');
  });

  it('recognises commune names regardless of case', () => {
    expect(photonAddress({ district: 'Xuân Hương', county: 'phường Xuân Hương - Đà Lạt' })).toBe(
      'phường Xuân Hương - Đà Lạt',
    );
  });

  it('prefers the full official commune name when Photon has it', () => {
    expect(
      photonAddress({
        district: 'Xuân Hương',
        county: 'Phường Xuân Hương - Đà Lạt',
        state: 'Lâm Đồng',
      }),
    ).toBe('Phường Xuân Hương - Đà Lạt, Lâm Đồng');
    // a county that is not a commune (e.g. an old district) is not used
    expect(photonAddress({ district: 'Phú Lộc', county: 'Huyện Phú Lộc', city: 'Huế' })).toBe(
      'Phú Lộc, Huế',
    );
  });
});

describe('placeFromMapsUrl', () => {
  it('keeps the original link and the place name from the URL', () => {
    const long =
      'https://www.google.com/maps/place/Ch%E1%BB%A3+%C4%90%C3%A0+L%E1%BA%A1t/@11.94,108.43,17z';
    expect(placeFromMapsUrl(long, 'https://maps.app.goo.gl/abc', 'Chợ')).toEqual({
      name: 'Chợ Đà Lạt',
      lat: 11.94,
      lng: 108.43,
      mapsUrl: 'https://maps.app.goo.gl/abc',
    });
  });

  it('uses the fallback name when the link only has coordinates', () => {
    const url = 'https://www.google.com/maps?q=11.9,108.4';
    expect(placeFromMapsUrl(url, url, 'Cà phê')).toMatchObject({ name: 'Cà phê', lat: 11.9 });
  });

  it('returns null for links without coordinates', () => {
    expect(placeFromMapsUrl('https://www.google.com/maps/search/pho', 'x', 'y')).toBeNull();
  });
});

describe('looksLikeUrl', () => {
  it('detects pasted links', () => {
    expect(looksLikeUrl(' https://maps.app.goo.gl/x')).toBe(true);
    expect(looksLikeUrl('Hồ Gươm')).toBe(false);
  });
});

// ---------- Issue #2: links that only NAME the place (?q=<name, address>&ftid=…) ----------

// What https://maps.app.goo.gl/KJrQpAmNJKuUjdC29 (the issue's link) resolves to.
const ISSUE_URL =
  'https://maps.google.com/?q=Win+Villa+Coffee,+5+Khe+Sanh,+Xu%C3%A2n+H%C6%B0%C6%A1ng+-+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng&ftid=0x3171136107aad9ad:0x8ee88fa558b8064d&entry=gps';

describe('mapsTextQuery / splitMapsQuery', () => {
  it('extracts the ?q= text of the new share format (ftid ignored)', () => {
    expect(mapsTextQuery(ISSUE_URL)).toBe(
      'Win Villa Coffee, 5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng',
    );
  });

  it('not for coordinates, other params or other sites', () => {
    expect(mapsTextQuery('https://www.google.com/maps?q=11.94,108.43')).toBeNull();
    expect(mapsTextQuery('https://www.google.com/maps/place/X/@11.9,108.4,15z')).toBeNull();
    expect(mapsTextQuery('https://evil.example/maps?q=Win+Villa')).toBeNull();
  });

  it('a /place/<name> link with no ?q= and no coordinates: its name (PR #96 review)', () => {
    expect(
      mapsTextQuery(
        'https://www.google.com/maps/place/Win+Villa+Coffee,+5+Khe+Sanh,+%C4%90%C3%A0+L%E1%BA%A1t/',
      ),
    ).toBe('Win Villa Coffee, 5 Khe Sanh, Đà Lạt');
    // ?q= still comes first; a path name with coordinates needs no search.
    expect(mapsTextQuery('https://www.google.com/maps/place/X/?q=Win+Villa')).toBe('Win Villa');
    expect(mapsTextQuery('https://www.google.com/maps/place/X/data=!3d11.9!4d108.4')).toBeNull();
    expect(mapsTextQuery('https://www.google.com/maps/place/11.9,108.4')).toBeNull();
  });

  it('splits name · street (no house number) · towns', () => {
    expect(splitMapsQuery('Win Villa Coffee, 5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng')).toEqual({
      name: 'Win Villa Coffee',
      address: '5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng',
      street: 'Khe Sanh',
      streetAddress: '5 Khe Sanh',
      localities: ['Xuân Hương', 'Đà Lạt', 'Lâm Đồng'],
    });
    expect(splitMapsQuery('Chợ Bến Thành')).toEqual({
      name: 'Chợ Bến Thành',
      address: '',
      street: undefined,
      localities: [],
    });
  });

  it('query variants: address, name + town, name (the full string finds nothing)', () => {
    const q = splitMapsQuery(mapsTextQuery(ISSUE_URL)!);
    expect(queryVariants(q)).toEqual([
      { text: '5 Khe Sanh, Đà Lạt', kind: 'address' }, // issue #59: most specific first
      { text: 'Win Villa Coffee Đà Lạt', kind: 'name' },
      { text: 'Win Villa Coffee', kind: 'name' },
      // no bare "Khe Sanh, Đà Lạt": the address query already returns the street
    ]);
  });
});

describe('confidentMatch — fill in only when sure', () => {
  const q = splitMapsQuery('Win Villa Coffee, 5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng');
  const at = (name: string, address?: string) => ({ name, lat: 11.9, lng: 108.4, address });

  it('sure: same name (any case / diacritics) IN the link town', () => {
    expect(
      confidentMatch(q, [at('WIN VILLA COFFEE', 'Khe Sanh, Phường Xuân Hương, Lâm Đồng')]),
    ).not.toBeNull();
    expect(fold('Đà Lạt')).toBe('da lat');
  });
  it('sure: the unnamed building on the link street, in the link town (the issue case)', () => {
    const unnamed = at('Khe Sanh', 'Khe Sanh, Đà Lạt, Lâm Đồng');
    expect(confidentMatch(q, [unnamed])).toBe(unnamed);
  });
  it('unsure: another place in the same town; a lone generic word', () => {
    expect(confidentMatch(q, [at('ROY Villa - Coffee', 'Trần Bình Trọng, Đà Lạt')])).toBeNull();
    expect(confidentMatch(splitMapsQuery('Cafe Tùng, Đà Lạt'), [at('Cafe')])).toBeNull();
    expect(confidentMatch(q, [at('Khe Sanh', 'Khe Sanh, Nha Trang')])).toBeNull(); // other town
  });

  // Review PR #31 — Photon's real top hits for "Highlands Coffee Đà Lạt" (03/12/2026).
  it('chains: the same name in another city is NOT sure (would land 1 000 km away)', () => {
    const chain = splitMapsQuery('Highlands Coffee, 12 Ba Tháng Hai, Phường 1 - Đà Lạt, Lâm Đồng');
    const elsewhere = [
      at('Highlands Coffee', 'Hà Nội'),
      at('Highlands Coffee', 'Bắc Ninh'),
      at('Highlands Coffee', 'Thành phố Hồ Chí Minh'),
    ];
    expect(confidentMatch(chain, elsewhere)).toBeNull();
    // Real second try: a Đà Lạt branch on ANOTHER street — still another branch.
    const otherStreet = at(
      'Highlands Coffee',
      '01 03 Hai Bà Trưng, Phường Cam Ly - Đà Lạt, Lâm Đồng',
    );
    expect(confidentMatch(chain, [...elsewhere, otherStreet])).toBeNull();
    const here = at('Highlands Coffee', 'Ba Tháng Hai, Đà Lạt, Lâm Đồng');
    expect(confidentMatch(chain, [...elsewhere, otherStreet, here])).toBe(here);
  });

  it('no street in the link: the same name in the link town is enough', () => {
    const noStreet = splitMapsQuery('Thiền viện Trúc Lâm, Đà Lạt, Lâm Đồng');
    const found = at('Thiền viện Trúc Lâm', 'Phường 3 - Đà Lạt, Lâm Đồng');
    expect(confidentMatch(noStreet, [found])).toBe(found);
  });

  it('the province alone does not confirm: Khe Sanh in Bảo Lộc is not Khe Sanh in Đà Lạt', () => {
    expect(linkTowns(q)).toEqual(['xuan huong', 'da lat']);
    expect(confidentMatch(q, [at('Khe Sanh', 'Khe Sanh, Bảo Lộc, Lâm Đồng')])).toBeNull();
    // A link naming only a province still uses it.
    expect(linkTowns(splitMapsQuery('Hồ Tuyền Lâm, Lâm Đồng'))).toEqual(['lam dong']);
  });

  // Second review of PR #31: "phuong 10" contains "phuong 1" as a substring.
  it('"Phường 1 - Đà Lạt" is not confirmed by a branch in Phường 10, Quận 3, TP.HCM', () => {
    const p1 = splitMapsQuery('Highlands Coffee, Phường 1 - Đà Lạt, Lâm Đồng');
    expect(linkTowns(p1)).toEqual(['da lat']); // numbered units prove nothing
    const hcm = at('Highlands Coffee', 'Võ Văn Tần, Phường 10, Quận 3, Thành phố Hồ Chí Minh');
    expect(confidentMatch(p1, [hcm])).toBeNull();
    const dalat = at('Highlands Coffee', 'Phường 1 - Đà Lạt, Lâm Đồng');
    expect(confidentMatch(p1, [hcm, dalat])).toBe(dalat);
  });

  it('two branches in the link town and no street to tell them apart → suggestions', () => {
    const p1 = splitMapsQuery('Highlands Coffee, Phường 1 - Đà Lạt, Lâm Đồng');
    const camLy = at('Highlands Coffee', 'Hai Bà Trưng, Phường Cam Ly - Đà Lạt, Lâm Đồng');
    const other = { ...at('Highlands Coffee', 'Ba Tháng Hai, Đà Lạt, Lâm Đồng'), lat: 11.95 };
    expect(confidentMatch(p1, [camLy, other])).toBeNull();
    expect(confidentMatch(p1, [camLy, { ...camLy }])).toBe(camLy); // same point twice = one place
  });

  it('whole words only', () => {
    expect(hasWords('phuong 10 quan 3', 'phuong 1')).toBe(false);
    expect(hasWords('khe sanh da lat', 'da lat')).toBe(true);
    expect(hasWords('lac duong', 'lac')).toBe(true);
    expect(hasWords('dalat', 'da lat')).toBe(false);
  });

  it('a link with no place-name cannot be confirmed: suggestions only', () => {
    expect(
      confidentMatch(splitMapsQuery('Win Villa Coffee'), [at('Win Villa Coffee', 'Đà Lạt')]),
    ).toBeNull();
  });
});

describe('placeFromMapsLink — no more dead "Link này không có tọa độ"', () => {
  afterEach(() => vi.restoreAllMocks());
  const signal = new AbortController().signal;
  const SHORT = 'https://maps.app.goo.gl/KJrQpAmNJKuUjdC29';
  const api = (body: unknown, status = 200) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body, { status }));

  it('coordinates in the link: no network, the pasted link kept', async () => {
    const m = vi.spyOn(globalThis, 'fetch');
    const url = 'https://www.google.com/maps/place/Ho/@11.94,108.43,15z';
    expect(await placeFromMapsLink(url, 'x', signal)).toEqual({
      place: { name: 'Ho', lat: 11.94, lng: 108.43, mapsUrl: url },
    });
    expect(m).not.toHaveBeenCalled();
  });

  it('located by the Worker → the place, with the SHORT link the user pasted as mapsUrl', async () => {
    api({
      url: ISSUE_URL,
      query: 'Win Villa Coffee',
      place: { name: 'Win Villa Coffee', lat: 11.93801, lng: 108.45976, address: '5 Khe Sanh' },
    });
    expect(await placeFromMapsLink(SHORT, 'x', signal)).toEqual({
      place: {
        name: 'Win Villa Coffee',
        lat: 11.93801,
        lng: 108.45976,
        address: '5 Khe Sanh',
        mapsUrl: SHORT,
      },
    });
  });

  it('unsure → candidates (each keeps the link) + the name, instead of throwing', async () => {
    api({
      url: ISSUE_URL,
      query: 'Win Villa Coffee',
      candidates: [{ name: 'ROY Villa - Coffee', lat: 11.94568, lng: 108.42901 }],
    });
    expect(await placeFromMapsLink(SHORT, 'x', signal)).toEqual({
      query: 'Win Villa Coffee',
      address: '', // an older Worker answer without it
      candidates: [{ name: 'ROY Villa - Coffee', lat: 11.94568, lng: 108.42901, mapsUrl: SHORT }],
    });
  });

  it('nothing found → empty candidates, still no throw', async () => {
    api({
      url: ISSUE_URL,
      query: 'Win Villa Coffee',
      address: '5 Khe Sanh, Đà Lạt',
      candidates: [],
    });
    expect(await placeFromMapsLink(SHORT, 'x', signal)).toEqual({
      query: 'Win Villa Coffee',
      address: '5 Khe Sanh, Đà Lạt', // issue #59: the app can say what it could not find
      candidates: [],
    });
  });

  it('Photon unanswered and nothing found → "try again", not "cannot be located" (PR #60 review)', async () => {
    api({ url: ISSUE_URL, query: 'Win Villa Coffee', candidates: [], partial: true });
    // a result, flagged — pinning on the map still works without Photon (PR #60 review)
    expect(await placeFromMapsLink(SHORT, 'x', signal)).toEqual({
      query: 'Win Villa Coffee',
      address: '',
      candidates: [],
      partial: true,
    });
    // partial but with suggestions: they are still offered
    api({
      url: ISSUE_URL,
      query: 'Win Villa Coffee',
      partial: true,
      candidates: [{ name: 'Win Villa Coffee', lat: 1, lng: 2 }],
    });
    expect(await placeFromMapsLink(SHORT, 'x', signal)).toMatchObject({
      candidates: [{ name: 'Win Villa Coffee' }],
    });
  });

  it('a long ?q= link (no coordinates) goes to the Worker too', async () => {
    const m = api({ url: ISSUE_URL, query: 'Win Villa Coffee', candidates: [] });
    await placeFromMapsLink(ISSUE_URL, 'x', signal);
    expect(String(m.mock.calls[0]![0])).toBe(
      `/api/geo/resolve?url=${encodeURIComponent(ISSUE_URL)}`,
    );
  });

  it('a link with neither coordinates nor a name: says so instead of searching the activity title', async () => {
    api({ url: 'https://www.google.com/maps' });
    await expect(
      placeFromMapsLink('https://www.google.com/maps', 'Ăn sáng', signal),
    ).rejects.toThrow('Link này không có tên hay tọa độ của địa điểm');
  });

  it('only an unusable link is an error', async () => {
    await expect(placeFromMapsLink('https://evil.example/x', 'x', signal)).rejects.toBeInstanceOf(
      GeoError,
    );
    api({ error: 'Could not resolve link' }, 422);
    await expect(placeFromMapsLink(SHORT, 'x', signal)).rejects.toThrow('Không mở được link này');
  });
});
