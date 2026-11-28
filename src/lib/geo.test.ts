import { describe, expect, it } from 'vitest';
import {
  looksLikeUrl,
  photonAddress,
  photonReverseUrl,
  photonSearchUrl,
  placeFromMapsUrl,
  placesFromPhoton,
} from './geo';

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
