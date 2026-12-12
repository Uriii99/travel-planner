import { describe, expect, it } from 'vitest';
import type { Place } from '../types/trip';
import {
  dayRouteUrls,
  directionsUrl,
  googleMapsLabel,
  googleMapsUrl,
  opensOriginalSpot,
  pinMapsUrl,
  isGoogleMapsUrl,
  isShortMapsUrl,
  coordsFromPlaceHtml,
  ownPinFromPlaceHtml,
  isMapsPageHost,
  placeIdFromGoogleUrl,
  MAX_WAYPOINTS,
  parseGoogleMapsUrl,
  placeNameFromGoogleUrl,
} from './maps';

const p = (lat: number, lng: number, name = 'P'): Place => ({ name, lat, lng });

describe('pinMapsUrl / one-place day route (PR #96 review)', () => {
  const link = { ...p(11.9, 108.4), mapsUrl: 'https://maps.app.goo.gl/x' };
  it('a moved link place opens its moved point; any other place opens as before', () => {
    const at = 'https://www.google.com/maps/search/?api=1&query=11.9%2C108.4';
    expect(pinMapsUrl({ ...link, pin: 'moved' })).toBe(at);
    expect(dayRouteUrls([{ ...link, pin: 'moved' }])).toEqual([at]);
    expect(pinMapsUrl(link)).toBe(link.mapsUrl);
    // A link pinned by hand (could not be located): its pin, by coordinates.
    expect(pinMapsUrl({ ...link, pin: 'click' })).toBe(at);
    expect(dayRouteUrls([link])).toEqual([link.mapsUrl]);
  });
});

describe('a moved link place (PR #96, option c)', () => {
  const link = { ...p(11.9, 108.4), mapsUrl: 'https://maps.app.goo.gl/x' };
  it('says the link opens the original spot only for a link place whose pin was set on our map', () => {
    expect(googleMapsLabel({ ...link, pin: 'moved' })).toBe('Google Maps (vị trí gốc)');
    expect(opensOriginalSpot({ ...link, pin: 'moved' })).toBe(true);
    expect(googleMapsLabel(link)).toBe('Google Maps');
    // Pinned by hand: the link opens Google's spot too, not our pin (PR #96 review).
    expect(googleMapsLabel({ ...link, pin: 'click' })).toBe('Google Maps (vị trí gốc)');
    expect(googleMapsLabel({ ...p(11.9, 108.4), pin: 'moved' })).toBe('Google Maps');
  });
});

describe('googleMapsUrl', () => {
  it('prefers the pasted link', () => {
    const mapsUrl = 'https://maps.app.goo.gl/abc';
    expect(googleMapsUrl({ ...p(1, 2), mapsUrl })).toBe(mapsUrl);
  });

  it('falls back to coordinates', () => {
    expect(googleMapsUrl(p(11.94, 108.44))).toBe(
      'https://www.google.com/maps/search/?api=1&query=11.94%2C108.44',
    );
  });

  it('falls back to name and address', () => {
    expect(googleMapsUrl({ name: 'Chợ Đà Lạt', address: 'Lâm Đồng', lat: NaN, lng: NaN })).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Chợ Đà Lạt, Lâm Đồng')}`,
    );
  });
});

describe('directionsUrl', () => {
  it('points at the destination', () => {
    expect(directionsUrl(p(11.94, 108.44))).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=11.94%2C108.44',
    );
  });
});

describe('dayRouteUrls', () => {
  it('returns nothing without places and a search link for one place', () => {
    expect(dayRouteUrls([])).toEqual([]);
    expect(dayRouteUrls([p(1, 2)])).toHaveLength(1);
  });

  it('builds origin, waypoints and destination in order', () => {
    const [url] = dayRouteUrls([p(1, 1), p(2, 2), p(3, 3)]);
    const params = new URL(url!).searchParams;
    expect(params.get('origin')).toBe('1,1');
    expect(params.get('waypoints')).toBe('2,2');
    expect(params.get('destination')).toBe('3,3');
  });

  it('splits long days and chains the links', () => {
    const pts = Array.from({ length: 15 }, (_, i) => p(i, i));
    const urls = dayRouteUrls(pts).map((u) => new URL(u).searchParams);
    expect(urls).toHaveLength(2);
    expect(urls[0]!.get('waypoints')!.split('|')).toHaveLength(MAX_WAYPOINTS);
    expect(urls[1]!.get('origin')).toBe(urls[0]!.get('destination'));
    expect(urls[1]!.get('destination')).toBe('14,14');
  });

  it('skips places without coordinates', () => {
    expect(dayRouteUrls([p(1, 1), { name: 'x', lat: NaN, lng: NaN }, p(2, 2)])[0]).not.toContain(
      'waypoints',
    );
  });
});

describe('parseGoogleMapsUrl', () => {
  it('reads the exact pin of a place link', () => {
    const url =
      'https://www.google.com/maps/place/H%E1%BB%93+Xu%C3%A2n+H%C6%B0%C6%A1ng/@11.9416,108.4,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d11.9420!4d108.4445';
    expect(parseGoogleMapsUrl(url)).toEqual({ lat: 11.942, lng: 108.4445, name: 'Hồ Xuân Hương' });
  });

  it('reads query and viewport coordinates', () => {
    expect(
      parseGoogleMapsUrl('https://www.google.com/maps/search/?api=1&query=11.9,108.4'),
    ).toEqual({
      lat: 11.9,
      lng: 108.4,
    });
    expect(parseGoogleMapsUrl('https://maps.google.com/?q=10.77,106.70')).toEqual({
      lat: 10.77,
      lng: 106.7,
    });
    expect(parseGoogleMapsUrl('https://www.google.com/maps/@10.5,106.5,14z')).toEqual({
      lat: 10.5,
      lng: 106.5,
    });
  });

  it('rejects non-Google and coordinate-less links', () => {
    expect(parseGoogleMapsUrl('https://evil.example/maps/@1,2,3z')).toBeNull();
    expect(parseGoogleMapsUrl('https://www.google.com/maps/search/pho')).toBeNull();
    expect(parseGoogleMapsUrl('not a url')).toBeNull();
    expect(parseGoogleMapsUrl('https://www.google.com/maps/@95,200,3z')).toBeNull();
  });

  it('detects short links', () => {
    expect(isShortMapsUrl('https://maps.app.goo.gl/AbC123')).toBe(true);
    expect(isShortMapsUrl('http://maps.app.goo.gl/AbC123')).toBe(false);
    expect(isShortMapsUrl('https://maps.app.goo.gl.evil.example/x')).toBe(false);
    expect(isShortMapsUrl('https://goo.gl/maps/AbC')).toBe(true);
    expect(isShortMapsUrl('https://goo.gl/AbC')).toBe(false);
  });

  it.each([
    'https://www.google.com/maps/@1,2,3z',
    'https://www.google.com.vn/maps/@1,2,3z',
    'https://google.co.uk/maps/@1,2,3z',
    'https://maps.google.de/?q=1,2',
  ])('accepts Google host %s', (url) => {
    expect(isGoogleMapsUrl(url)).toBe(true);
  });

  it.each([
    'https://www.google.com.attacker.io/maps/@1,2,3z',
    'https://www.google.evil.net/maps/@1,2,3z',
    'https://google.com.evil/maps/@1,2,3z',
    'http://www.google.com/maps/@1,2,3z',
    'https://notgoogle.com/maps/@1,2,3z',
  ])('rejects look-alike %s', (url) => {
    expect(isGoogleMapsUrl(url)).toBe(false);
  });

  it('still reads coordinates when the path has a broken escape', () => {
    expect(
      parseGoogleMapsUrl('https://www.google.com/maps/place/Caf%E9/@10.7,106.7,15z'),
    ).toMatchObject({ lat: 10.7, lng: 106.7 });
  });
});

describe('place page pin and place name (issue #2, Google link)', () => {
  it('reads the place pin embedded in the page', () => {
    const html = '<script>x=[[1,"!3d11.93801!4d108.45976"]]</script>';
    expect(coordsFromPlaceHtml(html)).toEqual({ lat: 11.93801, lng: 108.45976 });
  });

  it('several distinct pins (nearby places) and no anchor: no guess (review phase-9)', () => {
    const html = '"!3d11.93801!4d108.45976" … "!3d11.95000!4d108.43000"';
    expect(coordsFromPlaceHtml(html)).toBeNull();
    // the same spot repeated is still one place
    expect(coordsFromPlaceHtml('"!3d11.93801!4d108.45976" "!3d11.938012!4d108.459761"')).toEqual({
      lat: 11.93801,
      lng: 108.45976,
    });
  });

  it('one pin mentioned twice a few metres apart is one place, across a 4-decimal cell edge (PR #96 review)', () => {
    // 10.77694 → cell 10.7769, 10.77702 → cell 10.7770: ~9 m apart.
    const html = '"!3d10.77694!4d106.70095" "!3d10.77702!4d106.70095"';
    expect(coordsFromPlaceHtml(html)).toEqual({ lat: 10.77694, lng: 106.70095 });
    // ~30 m apart: two places, no guess.
    expect(coordsFromPlaceHtml('"!3d10.77694!4d106.70095" "!3d10.77721!4d106.70095"')).toBeNull();
  });

  it("the pin right after the place's own id wins over pins listed before it", () => {
    const id = '0x317112e1:0xabc123';
    const html = `"!1s0xother:0x1!8m2!3d11.95!4d108.43" "!1s${id}!8m2!3d11.93801!4d108.45976"`;
    expect(coordsFromPlaceHtml(html, id)).toEqual({ lat: 11.93801, lng: 108.45976 });
    expect(placeIdFromGoogleUrl(`https://www.google.com/maps/place/X/data=!4m2!3m1!1s${id}`)).toBe(
      id,
    );
  });

  it('ownPinFromPlaceHtml: only the pin after the id; a lone pin without it is not "own" (PR #96 review)', () => {
    const id = '0x317112e1:0xabc123';
    expect(ownPinFromPlaceHtml(`"!1s${id}!8m2!3d11.93801!4d108.45976"`, id)).toEqual({
      lat: 11.93801,
      lng: 108.45976,
    });
    expect(ownPinFromPlaceHtml('"!3d11.93801!4d108.45976"', id)).toBeNull();
    // Hex case may differ between the link and the page.
    expect(ownPinFromPlaceHtml(`"!1s${id}!8m2!3d11.93801!4d108.45976"`, id.toUpperCase())).toEqual({
      lat: 11.93801,
      lng: 108.45976,
    });
    expect(coordsFromPlaceHtml('"!3d11.93801!4d108.45976"', id)).toEqual({
      lat: 11.93801,
      lng: 108.45976,
    });
  });

  it('a first mention of the id with no pin after it (link tag) does not hide a later one (review phase-9)', () => {
    const id = '0x317112e1:0xabc123';
    const html = `<link href="…!1s${id}"> "!1s0xother:0x1!8m2!3d11.95!4d108.43" "!1s${id}!8m2!3d11.93801!4d108.45976"`;
    expect(coordsFromPlaceHtml(html, id)).toEqual({ lat: 11.93801, lng: 108.45976 });
  });

  it('an encoded "/" in the place name is kept, not read as a path separator (review phase-9)', () => {
    expect(
      placeNameFromGoogleUrl(
        'https://www.google.com/maps/place/34%2F2+L%C3%BD+Th%C6%B0%E1%BB%9Dng+Ki%E1%BB%87t/data=!4m2',
      ),
    ).toBe('34/2 Lý Thường Kiệt');
  });

  it('only Google Maps hosts may serve a place page', () => {
    expect(isMapsPageHost('www.google.com')).toBe(true);
    expect(isMapsPageHost('maps.app.goo.gl')).toBe(true);
    expect(isMapsPageHost('google.com.xyz')).toBe(false);
    expect(isMapsPageHost('evil.www.google.com')).toBe(false);
  });

  it('ignores the viewport centre and invalid or missing pins', () => {
    expect(coordsFromPlaceHtml('https://www.google.com/maps/@11.9,108.4,15z')).toBeNull();
    expect(coordsFromPlaceHtml('!3d95.0!4d108.0')).toBeNull();
    expect(coordsFromPlaceHtml('<html>nothing</html>')).toBeNull();
  });

  it('takes the place name from the path, decoded; null when there is none', () => {
    expect(
      placeNameFromGoogleUrl('https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2'),
    ).toBe('Win Villa Coffee');
    expect(placeNameFromGoogleUrl('https://www.google.com/maps/@11.9,108.4,15z')).toBeNull();
    expect(placeNameFromGoogleUrl('https://example.com/place/Abc')).toBeNull();
  });
});
