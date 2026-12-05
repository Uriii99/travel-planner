import { LngLatBounds, Marker, Popup, type GeoJSONSource, type Map } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { formatTimeRange } from '../../lib/dates';
import { directionsUrl, googleMapsUrl } from '../../lib/maps';
import type { Activity, Place } from '../../types/trip';
import {
  createMap,
  markerElement,
  setMarkerSelected,
  VN_VIEW,
  whenBasemapSettles,
} from './maplibre';
import { dayColorHex } from '../itinerary/dayColors';
import { STATUS_LABEL } from '../itinerary/categories';

type Props = {
  dayId: string;
  /** 0-based day index — markers and the route line take the day's colour (1b). */
  dayIndex: number;
  activities: Activity[];
  selectedId: string | null;
  /** Changes on every selection, including re-selecting the same activity. */
  selectTick: number;
  onSelect: (id: string) => void;
};

type Placed = { a: Activity & { place: Place }; n: number };

const ROUTE_SOURCE = 'day-route';

export default function TripMap({
  dayId,
  dayIndex,
  activities,
  selectedId,
  selectTick,
  onSelect,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map | null>(null);
  const markers = useRef(
    new globalThis.Map<
      string,
      { marker: Marker; keydown: (e: KeyboardEvent) => void; popup: () => HTMLElement }
    >(),
  );
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  // Number = position in the day (same as the cards), even if some have no place.
  const points: Placed[] = activities
    .map((a, i) => ({ a, n: i + 1 }))
    .filter((p): p is Placed => Boolean(p.a.place));
  // One JSON.stringify over the whole structure: concatenating a string with the array
  // would stringify `place` as "[object Object]" and moving a place would not redraw.
  const dataKey = JSON.stringify([
    dayIndex,
    points.map((p) => [p.a.id, p.n, p.a.status, p.a.title, p.a.startTime, p.a.endTime, p.a.place]),
  ]);
  const fitKey = `${dayId}|${points.map((p) => `${p.a.place.lat},${p.a.place.lng}`).join(';')}`;
  const latest = useRef(points);
  const selectedIdRef = useRef(selectedId);
  useEffect(() => {
    latest.current = points;
    selectedIdRef.current = selectedId;
  });

  // Route coordinates of the current day, kept so the line can be drawn whenever the
  // style finishes loading (it may load after the markers, or never when offline).
  const routeRef = useRef<number[][]>([]);
  // Day colour for the route layer at creation time: the layer may be added after the map
  // was already handed over (style error first, then a late load), when the colour effect
  // below has already run and found no layer.
  const dayIndexRef = useRef(dayIndex);
  useEffect(() => {
    dayIndexRef.current = dayIndex;
  });

  // Create the map once. Markers don't need the style, so the map is handed over as soon
  // as the style loads OR fails (offline, service down): the itinerary still shows.
  useEffect(() => {
    const m = createMap(container.current!, VN_VIEW);
    m.on('load', () => {
      m.addSource(ROUTE_SOURCE, { type: 'geojson', data: routeData(routeRef.current) });
      m.addLayer({
        id: ROUTE_SOURCE,
        type: 'line',
        source: ROUTE_SOURCE,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          // = --color-day-N (MapLibre paint cannot read CSS variables).
          'line-color': dayColorHex(dayIndexRef.current),
          'line-width': 3,
          'line-opacity': 0.7,
          'line-dasharray': [2, 2],
        },
      });
      setMap(m);
    });
    whenBasemapSettles(m, () => setMap(m));
    const markerMap = markers.current;
    return () => {
      markerMap.clear();
      m.remove();
    };
  }, []);

  // Markers and route line follow the activities.
  useEffect(() => {
    if (!map) return;
    const pts = latest.current;
    // F5: drop the keyboard listeners explicitly before the elements go — a detached
    // node would be GC'd with its listener anyway, but an explicit remove keeps the
    // lifecycle obvious and the leak impossible even if a reference survives elsewhere.
    for (const { marker, keydown } of markers.current.values()) {
      marker.getElement().removeEventListener('keydown', keydown);
      marker.remove();
    }
    markers.current.clear();
    for (const { a, n } of pts) {
      const el = markerElement(n, a.status, {
        dayIndex,
        title: a.title,
        statusLabel: STATUS_LABEL[a.status],
      });
      el.title = `${n}. ${a.title}`;
      el.addEventListener('click', (e) => {
        // Keep the click from reaching the map, which would close the popup it opens.
        e.stopPropagation();
        onSelectRef.current(a.id);
      });
      // Enter/Space select exactly like a click (F5); Space must not scroll the page.
      const keydown = (e: KeyboardEvent) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onSelectRef.current(a.id);
      };
      el.addEventListener('keydown', keydown);
      const marker = new Marker({ element: el }).setLngLat([a.place.lng, a.place.lat]).addTo(map);
      markers.current.set(a.id, { marker, keydown, popup: () => popupContent(a, n) });
    }
    routeRef.current = pts
      .filter((p) => p.a.status !== 'skipped')
      .map((p) => [p.a.place.lng, p.a.place.lat]);
    (map.getSource(ROUTE_SOURCE) as GeoJSONSource | undefined)?.setData(
      routeData(routeRef.current),
    );
    // dayIndex is already encoded in dataKey; listing it satisfies exhaustive-deps.
  }, [map, dataKey, dayIndex]);

  // Route line takes the day's colour (1b). MapLibre paint cannot read CSS variables,
  // so the hex comes from the shared DAY_COLORS mirror (kept in sync by a test).
  useEffect(() => {
    if (!map || !map.getLayer(ROUTE_SOURCE)) return;
    map.setPaintProperty(ROUTE_SOURCE, 'line-color', dayColorHex(dayIndex));
  }, [map, dayIndex]);

  // Fit all points when the day or its places change; wait while the map is hidden.
  useEffect(() => {
    if (!map) return;
    const fit = () => {
      const el = map.getContainer();
      if (!el.offsetWidth || !el.offsetHeight) return false;
      map.resize();
      const pts = latest.current;
      if (pts.length === 0) map.jumpTo(VN_VIEW);
      else if (pts.length === 1)
        map.jumpTo({ center: [pts[0]!.a.place.lng, pts[0]!.a.place.lat], zoom: 14 });
      else {
        const bounds = new LngLatBounds();
        for (const p of pts) bounds.extend([p.a.place.lng, p.a.place.lat]);
        // Extra room at the bottom so no marker hides under the attribution box.
        map.fitBounds(bounds, {
          padding: { top: 50, left: 50, right: 50, bottom: 80 },
          maxZoom: 15,
          duration: 0,
        });
      }
      return true;
    };
    if (fit()) return;
    const observer = new ResizeObserver(() => {
      if (fit()) observer.disconnect();
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, fitKey]);

  // Highlight the selected marker and show its popup (rebuilt when its data changes).
  // One popup driven only by the selection; MapLibre's per-marker popups would toggle
  // on the same click and fight with this.
  useEffect(() => {
    if (!map) return;
    for (const [id, { marker }] of markers.current)
      setMarkerSelected(marker.getElement(), id === selectedId);
    const entry = selectedId ? markers.current.get(selectedId) : undefined;
    if (!entry) return;
    const popup = new Popup({ offset: 18, maxWidth: '260px' })
      .setLngLat(entry.marker.getLngLat())
      .setDOMContent(entry.popup())
      .addTo(map);
    return () => {
      popup.remove();
    };
  }, [map, selectedId, selectTick, dataKey]);

  // Move the view only when the user picks an activity — not when data changes, and not
  // for a pick made before the map existed (mobile map tab opened later).
  const handledTick = useRef(selectTick);
  useEffect(() => {
    if (!map || selectTick === handledTick.current) return;
    handledTick.current = selectTick;
    if (!map.getContainer().offsetWidth) return; // hidden map pane
    const entry = selectedIdRef.current ? markers.current.get(selectedIdRef.current) : undefined;
    if (entry) map.easeTo({ center: entry.marker.getLngLat(), duration: 400 });
  }, [map, selectTick]);

  // Same numbers as the map button in TripPage (stops still to visit), plus the skipped
  // stops that are drawn too (outlined marker, own Tab stop) — named, so the count of
  // markers a screen reader reaches adds up.
  const onMap = points.filter((p) => p.a.status !== 'skipped').length;
  const total = activities.filter((a) => a.status !== 'skipped').length;
  const skippedDrawn = points.length - onMap;
  return (
    <div
      ref={container}
      role="region"
      aria-label={`Bản đồ ngày ${dayIndex + 1}: ${onMap}/${total} điểm có tọa độ${
        skippedDrawn > 0 ? `, ${skippedDrawn} điểm bỏ qua` : ''
      }`}
      className="h-full w-full"
    />
  );
}

function routeData(coordinates: number[][]) {
  return coordinates.length > 1
    ? {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'LineString' as const, coordinates },
      }
    : { type: 'FeatureCollection' as const, features: [] };
}

/** Popup built with DOM APIs: user text goes in as textContent, never as HTML. */
function popupContent(a: Activity & { place: Place }, n: number): HTMLElement {
  const root = document.createElement('div');
  root.className = 'text-sm';
  const title = document.createElement('div');
  title.className = 'font-semibold';
  title.textContent = `${n}. ${a.title}`;
  const time = formatTimeRange(a.startTime, a.endTime);
  const sub = document.createElement('div');
  sub.className = 'text-slate-600';
  sub.textContent = time ? `${time} · ${a.place.name}` : a.place.name;
  const links = document.createElement('div');
  links.className = 'mt-1 flex gap-3';
  for (const [label, href] of [
    ['Google Maps', googleMapsUrl(a.place)],
    ['Chỉ đường', directionsUrl(a.place)],
  ] as const) {
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.className = 'text-brand-700 hover:underline';
    link.textContent = label;
    links.append(link);
  }
  root.append(title, sub, links);
  return root;
}
