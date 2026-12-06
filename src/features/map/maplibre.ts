import { Map as MapLibreMap, setWorkerUrl, type LngLatLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// Bundled same-origin worker: MapLibre would otherwise start it from a blob: URL,
// which our CSP (worker-src 'self') blocks.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { ActivityStatus } from '../../types/trip';
import { BASEMAP_STYLE_URL, vietnamizeStyle } from './vietnamStyle';

setWorkerUrl(workerUrl);

/** Whole of Vietnam including Hoàng Sa and Trường Sa. */
export const VN_VIEW = { center: [109, 15.5] as LngLatLike, zoom: 4.2 };

export function createMap(container: HTMLElement, view: { center: LngLatLike; zoom: number }) {
  return new MapLibreMap({
    container,
    style: BASEMAP_STYLE_URL,
    transformStyle: (_previous, next) => vietnamizeStyle(next),
    center: view.center,
    zoom: view.zoom,
    maxZoom: 18,
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
  });
}

/**
 * Run `fn` once the basemap style has loaded — or has failed to load (offline, service
 * down). Markers don't need the style, so the itinerary can still be shown. Errors of single
 * tiles (they carry a `sourceId`) are ignored: they don't stop the style from loading.
 */
export function whenBasemapSettles(m: MapLibreMap, fn: () => void) {
  m.on('load', fn);
  m.on('error', (e) => {
    if (!('sourceId' in e) && !m.isStyleLoaded()) fn();
  });
}

/**
 * Round numbered marker. The outer element is positioned by MapLibre (it owns its
 * transform); the inner one carries our classes, so colours need no inline style.
 *
 * F5 (GĐ 8 UI-3): activity markers are real keyboard targets — role="button", tabIndex,
 * a Vietnamese aria-label naming the stop and its state. The colour carries the DAY
 * (decision 1b: .mk-day-N), never the status: done shows a ✓ glyph instead of the number.
 * Keyboard activation is wired by TripMap, which owns the listener lifecycle.
 */
export function markerElement(
  label: number | null,
  status: ActivityStatus | 'pick',
  a11y?: { dayIndex: number; title: string; statusLabel: string },
) {
  const outer = document.createElement('div');
  // The pick marker is only an indicator: clicks pass through to the map (to re-pick).
  outer.className = status === 'pick' ? 'mk-wrap mk-wrap-static' : 'mk-wrap';
  if (status !== 'pick' && a11y) {
    outer.setAttribute('role', 'button');
    outer.tabIndex = 0;
    outer.setAttribute('aria-label', `Điểm ${label}: ${a11y.title}, ${a11y.statusLabel}`);
  }
  const inner = document.createElement('div');
  const dayCls = a11y ? ` mk-day-${(a11y.dayIndex % 4) + 1}` : '';
  inner.className = `mk mk-${status}${dayCls}`;
  inner.textContent = label === null ? '' : status === 'done' ? '✓' : String(label);
  outer.append(inner);
  return outer;
}

/**
 * Booking marker (decision 3, mockup booking-timeline.html): a rounded SQUARE carrying the
 * type icon — activity markers are numbered discs, so shape + icon tell them apart, never
 * the colour alone. Same keyboard contract as the activity markers (wired by TripMap).
 */
export function bookingMarkerElement(ariaLabel: string, icon?: SVGElement) {
  const outer = document.createElement('div');
  outer.className = 'mk-wrap';
  outer.setAttribute('role', 'button');
  outer.tabIndex = 0;
  outer.setAttribute('aria-label', ariaLabel);
  const inner = document.createElement('div');
  inner.className = 'mk-booking';
  if (icon) inner.append(icon);
  outer.append(inner);
  return outer;
}

export function setMarkerSelected(el: HTMLElement, selected: boolean) {
  el.classList.toggle('mk-wrap-sel', selected);
  el.firstElementChild?.classList.toggle('mk-sel', selected);
}
