import type { LatLngTuple, Map as LeafletMap, Marker as LeafletMarker } from 'leaflet';
import { useCallback, useEffect, useRef } from 'react';
import { MapContainer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import { formatTimeRange } from '../../lib/dates';
import { VN_CENTER } from '../../lib/geo';
import { directionsUrl, googleMapsUrl } from '../../lib/maps';
import type { Activity } from '../../types/trip';
import { markerIcon } from './leaflet';
import { OsmTiles } from './OsmTiles';
import { useAutoResize } from './useAutoResize';

type Props = {
  dayId: string;
  activities: Activity[];
  selectedId: string | null;
  /** Changes on every selection, including re-selecting the same activity. */
  selectTick: number;
  onSelect: (id: string) => void;
};

const ROUTE_STYLE = { color: '#2563eb', weight: 3, opacity: 0.7, dashArray: '6 6' };

export default function TripMap({ dayId, activities, selectedId, selectTick, onSelect }: Props) {
  // Number = position in the day (same as the cards), even if some have no place.
  const points = activities
    .map((a, i) => ({ a, n: i + 1 }))
    .filter((p): p is { a: Activity & { place: NonNullable<Activity['place']> }; n: number } =>
      Boolean(p.a.place),
    );
  const route: LatLngTuple[] = points
    .filter((p) => p.a.status !== 'skipped')
    .map((p) => [p.a.place.lat, p.a.place.lng]);
  const all: LatLngTuple[] = points.map((p) => [p.a.place.lat, p.a.place.lng]);
  const selected = points.find((p) => p.a.id === selectedId);

  return (
    <MapContainer center={VN_CENTER} zoom={5} className="h-full w-full">
      <OsmTiles />
      <FitView dayId={dayId} points={all} />
      <FollowSelection tick={selectTick} target={selected ? selected.a.place : null} />
      {route.length > 1 && <Polyline positions={route} pathOptions={ROUTE_STYLE} />}
      {points.map(({ a, n }) => (
        <ActivityMarker
          key={a.id}
          activity={a}
          number={n}
          selected={a.id === selectedId}
          selectTick={selectTick}
          onSelect={onSelect}
        />
      ))}
    </MapContainer>
  );
}

type MarkerProps = {
  activity: Activity & { place: NonNullable<Activity['place']> };
  number: number;
  selected: boolean;
  selectTick: number;
  onSelect: (id: string) => void;
};

function ActivityMarker({ activity: a, number, selected, selectTick, onSelect }: MarkerProps) {
  const ref = useRef<LeafletMarker>(null);
  const time = formatTimeRange(a.startTime, a.endTime);

  useEffect(() => {
    if (selected) ref.current?.openPopup();
  }, [selected, selectTick]);

  return (
    <Marker
      ref={ref}
      position={[a.place.lat, a.place.lng]}
      icon={markerIcon(number, a.status, selected)}
      zIndexOffset={selected ? 1000 : 0}
      title={`${number}. ${a.title}`}
      eventHandlers={{ click: () => onSelect(a.id) }}
    >
      <Popup>
        <div className="text-sm">
          <div className="font-semibold">
            {number}. {a.title}
          </div>
          <div className="text-slate-600">
            {time && `${time} · `}
            {a.place.name}
          </div>
          <div className="mt-1 flex gap-3">
            <a href={googleMapsUrl(a.place)} target="_blank" rel="noopener">
              Google Maps
            </a>
            <a href={directionsUrl(a.place)} target="_blank" rel="noopener">
              Chỉ đường
            </a>
          </div>
        </div>
      </Popup>
    </Marker>
  );
}

/**
 * Fit all markers when the day or its places change. If the map is hidden (mobile list
 * tab) the fit waits until it has a size.
 */
function FitView({ dayId, points }: { dayId: string; points: LatLngTuple[] }) {
  const map = useMap();
  const latest = useRef(points);
  const pending = useRef(true);
  const key = `${dayId}|${points.join(';')}`;

  const fit = useCallback((m: LeafletMap) => {
    const el = m.getContainer();
    if (!pending.current || !el.offsetWidth || !el.offsetHeight) return;
    pending.current = false;
    const pts = latest.current;
    if (pts.length === 0) m.setView(VN_CENTER, 5);
    else if (pts.length === 1) m.setView(pts[0]!, 15);
    else m.fitBounds(pts, { padding: [40, 40], maxZoom: 16 });
  }, []);

  useEffect(() => {
    latest.current = points;
  });

  useEffect(() => {
    pending.current = true;
    fit(map);
  }, [key, map, fit]);

  useAutoResize(fit);
  return null;
}

/** Pan to the selected activity's place each time something is selected. */
function FollowSelection({
  tick,
  target,
}: {
  tick: number;
  target: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  const latest = useRef(target);
  useEffect(() => {
    latest.current = target;
  });
  useEffect(() => {
    const t = latest.current;
    if (tick && t) map.panTo([t.lat, t.lng]);
  }, [tick, map]);
  return null;
}
