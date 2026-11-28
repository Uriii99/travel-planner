import { describe, expect, it } from 'vitest';
import type { Place } from '../types/trip';
import {
  dayRouteUrls,
  directionsUrl,
  googleMapsUrl,
  isShortMapsUrl,
  MAX_WAYPOINTS,
  parseGoogleMapsUrl,
} from './maps';

const p = (lat: number, lng: number, name = 'P'): Place => ({ name, lat, lng });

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
  });
});
