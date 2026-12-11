import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';

/** Where the user is, as the browser reports it. Nothing is stored or sent to the server. */
export type MyPosition = { lng: number; lat: number; accuracy: number };

/**
 * Why a locate attempt did not give a position. "denied" = the user (or the browser) refused
 * the permission; "timeout" = no fix in time; "unavailable" = no location service at all.
 */
export type LocateError = 'denied' | 'timeout' | 'unavailable';

/** Asked only when the user presses the button — never on page load (no auto-prompt). */
export const LOCATE_TIMEOUT_MS = 10_000;

/**
 * One position fix. A cached fix up to a minute old is fine for pointing at a map; no watch,
 * no tracking, no storage.
 */
export function locateOnce(): Promise<MyPosition> {
  return new Promise((resolve, reject) => {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!geo) {
      reject('unavailable' satisfies LocateError);
      return;
    }
    geo.getCurrentPosition(
      (p) =>
        resolve({
          lng: p.coords.longitude,
          lat: p.coords.latitude,
          accuracy: p.coords.accuracy,
        }),
      (err) =>
        reject(
          err.code === err.PERMISSION_DENIED
            ? 'denied'
            : err.code === err.TIMEOUT
              ? 'timeout'
              : 'unavailable',
        ),
      { enableHighAccuracy: false, timeout: LOCATE_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

const SOURCE = 'my-location';
const ACCURACY_LAYER = 'my-location-accuracy';
const DOT_LAYER = 'my-location-dot';

/** A circle polygon of `radiusM` metres around a point (the accuracy ring). */
function circle(lng: number, lat: number, radiusM: number, steps = 48): number[][] {
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * 2 * Math.PI;
    return [lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)];
  });
}

/**
 * Zoom for the view on a fix: street level (15, or closer if already there) for a good fix,
 * but never so close that a coarse fix's ring (Wi-Fi / IP location, km wide) fills the screen
 * and the dot looks exact — the ring's radius stays about 100 px (review phase-9).
 */
function zoomFor(m: MapLibreMap, p: MyPosition): number {
  // MapLibre's 512 px tiles: metres per pixel at zoom z = 78271.517 · cos(lat) / 2^z.
  const fit = Math.log2(
    (78271.517 * Math.cos((p.lat * Math.PI) / 180) * 100) / Math.max(p.accuracy, 5),
  );
  return Math.min(Math.max(m.getZoom(), 15), fit);
}

/**
 * Draw the position as a dot plus an accuracy ring on the map, and centre the view on it.
 * Idempotent: the source and layers are created once, then only their data changes.
 */
export function showMyPosition(
  m: MapLibreMap,
  p: MyPosition,
  basemapReady: boolean,
): 'drawn' | 'centred' {
  // Basemap failed (offline, no cached style): a source cannot be added to a style that never
  // loaded — move the view there and say so, instead of throwing. Told by the map's 'load'
  // having fired, NOT isStyleLoaded(): that is false whenever tiles are in flight, and would
  // drop the dot on a working map (review phase-9).
  if (!basemapReady) {
    m.easeTo({ center: [p.lng, p.lat], zoom: zoomFor(m, p) });
    return 'centred';
  }
  const data = {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { kind: 'accuracy' },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [circle(p.lng, p.lat, Math.max(p.accuracy, 5))],
        },
      },
      {
        type: 'Feature' as const,
        properties: { kind: 'dot' },
        geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
      },
    ],
  };
  const src = m.getSource(SOURCE) as GeoJSONSource | undefined;
  if (src) {
    src.setData(data);
  } else {
    m.addSource(SOURCE, { type: 'geojson', data });
    m.addLayer({
      id: ACCURACY_LAYER,
      type: 'fill',
      source: SOURCE,
      filter: ['==', ['get', 'kind'], 'accuracy'],
      paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.12 },
    });
    m.addLayer({
      id: DOT_LAYER,
      type: 'circle',
      source: SOURCE,
      filter: ['==', ['get', 'kind'], 'dot'],
      paint: {
        'circle-radius': 7,
        'circle-color': '#2563eb',
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
      },
    });
  }
  m.easeTo({ center: [p.lng, p.lat], zoom: zoomFor(m, p) });
  return 'drawn';
}
