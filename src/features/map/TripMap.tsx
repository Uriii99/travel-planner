import { LngLatBounds, Marker, Popup, type GeoJSONSource, type Map } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { EVENT_ICON, eventIconKey, type EventIconKey } from '../bookings/bookingIcons';
import { bookingEventLabel, bookingSelectId, type BookingEvent } from '../bookings/bookingTimeline';
import { formatTimeRange } from '../../lib/dates';
import { directionsUrl, googleMapsLabel, googleMapsUrl } from '../../lib/maps';
import { Z } from '../../lib/z';
import type { Activity, Booking, Place } from '../../types/trip';
import {
  bookingMarkerElement,
  createMap,
  markerElement,
  setMarkerSelected,
  VN_VIEW,
  whenBasemapSettles,
} from './maplibre';
import { popupOffset, spiderfy } from './spiderfy';
import { MyLocationButton } from './MyLocationButton';
import { dayColorHex } from '../itinerary/dayColors';
import { STATUS_LABEL } from '../itinerary/categories';

type Props = {
  dayId: string;
  /** 0-based day index — markers and the route line take the day's colour (1b). */
  dayIndex: number;
  activities: Activity[];
  /** The day's booking rows; those with a place get a square marker (decision 3). */
  bookings?: BookingEvent[];
  selectedId: string | null;
  /** Changes on every selection, including re-selecting the same activity. */
  selectTick: number;
  onSelect: (id: string) => void;
  /** "Sửa đặt chỗ" in a booking marker's popup. */
  onOpenBooking?: (bookingId: string) => void;
};

type Placed = { a: Activity & { place: Place }; n: number };
/** One marker per booking even when the day has both its rows (hotel in + out). */
type PlacedBooking = { b: Booking & { place: Place }; events: BookingEvent[] };

const ROUTE_SOURCE = 'day-route';

export default function TripMap({
  dayId,
  dayIndex,
  activities,
  bookings = [],
  selectedId,
  selectTick,
  onSelect,
  onOpenBooking,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map | null>(null);
  // The basemap (tiles) state, shown as a visible status: loading, ready, or failed (points still show).
  const [basemap, setBasemap] = useState<'loading' | 'ready' | 'failed'>('loading');
  const markers = useRef(
    new globalThis.Map<
      string,
      {
        marker: Marker;
        keydown: (e: KeyboardEvent) => void;
        popup: () => HTMLElement;
        /** Spiderfy pixel offset of this marker — the popup follows it (see spiderfy). */
        off: [number, number];
      }
    >(),
  );
  // Centre dots of spiderfied groups — non-interactive, tracked apart so the selection
  // logic never mistakes them for activity markers.
  const centreDots = useRef<Marker[]>([]);
  const onSelectRef = useRef(onSelect);
  const onOpenBookingRef = useRef(onOpenBooking);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onOpenBookingRef.current = onOpenBooking;
  });
  // Lucide icons rendered once by React (hidden) and cloned into the imperative booking
  // markers — MapLibre markers are plain DOM, and lucide-react is the only icon source.
  const icons = useRef<HTMLDivElement>(null);

  // Number = position in the day (same as the cards), even if some have no place.
  const points: Placed[] = activities
    .map((a, i) => ({ a, n: i + 1 }))
    .filter((p): p is Placed => Boolean(p.a.place));
  const placedBookings: PlacedBooking[] = [];
  for (const ev of bookings) {
    if (!ev.booking.place) continue;
    const known = placedBookings.find((p) => p.b.id === ev.booking.id);
    if (known) known.events.push(ev);
    else placedBookings.push({ b: ev.booking as Booking & { place: Place }, events: [ev] });
  }
  // One JSON.stringify over the whole structure: concatenating a string with the array
  // would stringify `place` as "[object Object]" and moving a place would not redraw.
  const dataKey = JSON.stringify([
    dayIndex,
    points.map((p) => [p.a.id, p.n, p.a.status, p.a.title, p.a.startTime, p.a.endTime, p.a.place]),
    placedBookings.map((p) => [
      p.b.id,
      p.b.type, // icon, label and popup follow the type (review PR #55)
      p.b.title,
      p.b.place,
      p.events.map((e) => e.key + e.kind + e.time),
    ]),
  ]);
  const coords = [...points.map((p) => p.a.place), ...placedBookings.map((p) => p.b.place)];
  const fitKey = `${dayId}|${coords.map((c) => `${c.lat},${c.lng}`).join(';')}`;
  const latest = useRef(points);
  const latestBookings = useRef(placedBookings);
  const selectedIdRef = useRef(selectedId);
  useEffect(() => {
    latest.current = points;
    latestBookings.current = placedBookings;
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
      setBasemap('ready');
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
    // isStyleLoaded() is also false after 'load' whenever tiles are in flight: an error then
    // (glyph, sprite while panning offline) must not flip a working map to "failed" for good.
    // Only an error before the first 'load' is the basemap failing (review phase-9) — and
    // only while the style document itself is not in: once it parsed ('style.load'), a
    // missing sprite or glyph is not a failed basemap, 'load' still follows (PR #96 review).
    let loaded = false;
    let styleParsed = false;
    m.on('style.load', () => {
      styleParsed = true;
    });
    m.on('load', () => {
      loaded = true;
    });
    m.on('error', (e) => {
      if (!loaded && !styleParsed && !('sourceId' in e) && !m.isStyleLoaded()) setBasemap('failed');
    });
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
    for (const dot of centreDots.current) dot.remove();
    centreDots.current = [];
    // Co-located stops fan out into a small ring (spiderfy) — created first so the centre
    // dots sit UNDER the numbered markers in DOM order.
    const bks = latestBookings.current;
    const spider = spiderfy([
      ...pts.map((p) => ({ id: p.a.id, place: p.a.place })),
      ...bks.map((p) => ({ id: bookingSelectId(p.b.id), place: p.b.place })),
    ]);
    for (const c of spider.centres) {
      const dot = document.createElement('div');
      dot.className = `mk-center mk-day-${(dayIndex % 4) + 1}`;
      centreDots.current.push(new Marker({ element: dot }).setLngLat([c.lng, c.lat]).addTo(map));
    }
    for (const { a, n } of pts) {
      const off: [number, number] = spider.offsets.get(a.id) ?? [0, 0];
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
      const marker = new Marker({ element: el, offset: off })
        .setLngLat([a.place.lng, a.place.lat])
        .addTo(map);
      markers.current.set(a.id, { marker, keydown, popup: () => popupContent(a, n), off });
    }
    // Booking markers: square + type icon (decision 3), outside the numbered sequence and
    // off the route line — the dashed line joins only the activities, in their order.
    for (const p of bks) {
      const id = bookingSelectId(p.b.id);
      const off: [number, number] = spider.offsets.get(id) ?? [0, 0];
      const label = p.events.map(eventWhen).join(', ');
      const iconKey = eventIconKey(p.events[0]!);
      const icon = icons.current?.querySelector(`[data-icon="${iconKey}"] svg`)?.cloneNode(true) as
        SVGElement | undefined;
      const el = bookingMarkerElement(`Đặt chỗ — ${label}: ${p.b.title}`, icon);
      el.title = `${label}: ${p.b.title}`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current(id);
      });
      const keydown = (e: KeyboardEvent) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onSelectRef.current(id);
      };
      el.addEventListener('keydown', keydown);
      const marker = new Marker({ element: el, offset: off })
        .setLngLat([p.b.place.lng, p.b.place.lat])
        .addTo(map);
      markers.current.set(id, {
        marker,
        keydown,
        popup: () => bookingPopupContent(p, (bid) => onOpenBookingRef.current?.(bid)),
        off,
      });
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
      const pts = [
        ...latest.current.map((p) => p.a.place),
        ...latestBookings.current.map((p) => p.b.place),
      ];
      if (pts.length === 0) map.jumpTo(VN_VIEW);
      else if (pts.length === 1) map.jumpTo({ center: [pts[0]!.lng, pts[0]!.lat], zoom: 14 });
      else {
        const bounds = new LngLatBounds();
        for (const p of pts) bounds.extend([p.lng, p.lat]);
        // Extra room at the bottom so no marker hides under the attribution box.
        map.fitBounds(bounds, {
          // top/right 64: clear of the 44 px location button at 12 px (review phase-9).
          padding: { top: 64, left: 50, right: 64, bottom: 80 },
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
    // The popup anchors at the true coordinates, so the spiderfy offset is applied on top
    // of MapLibre's per-anchor defaults for `offset: 18` (popupOffset): the tip stays on
    // the fanned-out marker, and the popup still clears it on whichever side it opens.
    const popup = new Popup({
      offset: popupOffset(entry.off),
      maxWidth: '260px',
    })
      .setLngLat(entry.marker.getLngLat())
      .setDOMContent(entry.popup())
      .addTo(map);
    popup.getElement().style.zIndex = String(Z.mapPopup);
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
    <>
      {/* `isolate`: the map's own stacking context, so the Z.map* values below never
          compete with the page's header, nav or dialogs. */}
      <div className="relative isolate h-full w-full">
        <div
          ref={container}
          role="region"
          aria-label={`Bản đồ ngày ${dayIndex + 1}: ${onMap}/${total} điểm có tọa độ${
            skippedDrawn > 0 ? `, ${skippedDrawn} điểm bỏ qua` : ''
          }${placedBookings.length > 0 ? `, ${placedBookings.length} đặt chỗ` : ''}`}
          className="h-full w-full"
        />
        <MyLocationButton map={map} basemapReady={basemap === 'ready'} />
        {basemap !== 'ready' && (
          // A small centred chip that taps pass through: in the "failed" state it never goes
          // away, and a pin in the bottom strip must stay tappable. 2.5 rem kept free on each
          // side for MapLibre's attribution (i) button, and bottom-11 sits above the attribution
          // text when it is expanded, so the OSM credit is never covered (review phase-9).
          <p
            role="status"
            style={{ zIndex: Z.mapControl }}
            className="pointer-events-none absolute bottom-11 left-1/2 max-w-[calc(100%-5rem)] -translate-x-1/2 rounded-chip bg-white/95 px-3 py-1.5 text-center text-xs text-slate-700 shadow"
          >
            {basemap === 'failed'
              ? 'Không tải được nền bản đồ. Các điểm vẫn hiển thị.'
              : 'Đang tải nền bản đồ…'}
          </p>
        )}
      </div>
      <div ref={icons} hidden>
        {ICON_KEYS.map((key) => {
          const Icon = EVENT_ICON[key];
          return (
            <span key={key} data-icon={key}>
              <Icon size={16} aria-hidden="true" />
            </span>
          );
        })}
      </div>
    </>
  );
}

// One hidden icon per marker look: check-in / check-out arrows, or the vehicle.
const ICON_KEYS = Object.keys(EVENT_ICON) as EventIconKey[];

/** "Trả phòng 11:00" — what a booking does on this day, and when. */
const eventWhen = (ev: BookingEvent) => `${bookingEventLabel(ev)} ${ev.time || 'trong ngày'}`;

/** Booking popup, DOM-built like the activity one: user text only via textContent. */
function bookingPopupContent(p: PlacedBooking, onEdit: (bookingId: string) => void): HTMLElement {
  const root = document.createElement('div');
  root.className = 'text-sm';
  const kind = document.createElement('div');
  kind.className = 'text-xs font-semibold text-accent-800 uppercase';
  kind.textContent = `Đặt chỗ · ${p.events.map(eventWhen).join(' · ')}`;
  const title = document.createElement('div');
  title.className = 'font-semibold';
  title.textContent = p.b.title;
  const sub = document.createElement('div');
  sub.className = 'text-slate-600';
  sub.textContent = p.b.place.name;
  const links = document.createElement('div');
  links.className = 'mt-1 flex items-center gap-3';
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'min-h-8 font-medium text-brand-700 hover:underline';
  edit.textContent = 'Sửa đặt chỗ';
  edit.addEventListener('click', () => onEdit(p.b.id));
  const maps = document.createElement('a');
  maps.href = googleMapsUrl(p.b.place);
  maps.target = '_blank';
  maps.rel = 'noopener';
  maps.className = 'text-brand-700 hover:underline';
  maps.textContent = googleMapsLabel(p.b.place);
  links.append(edit, maps);
  root.append(kind, title, sub, links, referenceCaption());
  return root;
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

/** Muted note under every map popup: the map is a reference, the link is the route. */
function referenceCaption(): HTMLElement {
  const note = document.createElement('p');
  note.className = 'mt-1 text-xs text-slate-500';
  note.textContent =
    'Bản đồ chỉ mang tính tham khảo — mở trong Google Maps để chỉ đường chính xác.';
  return note;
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
    [googleMapsLabel(a.place), googleMapsUrl(a.place)],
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
  root.append(title, sub, links, referenceCaption());
  return root;
}
