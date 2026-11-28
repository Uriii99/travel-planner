import { Marker, type Map } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createMap, markerElement, VN_VIEW } from './maplibre';

type Point = { lat: number; lng: number };

type Props = {
  /** Currently chosen point, shown as a red marker. */
  value: Point | null;
  /** Where to look when nothing is chosen yet (e.g. other places of the day). */
  near: Point | null;
  onPick: (lat: number, lng: number) => void;
};

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Small map for choosing a point by clicking/tapping. */
export default function PickMap({ value, near, onPick }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map | null>(null);
  const marker = useRef<Marker | null>(null);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  });
  const startRef = useRef(value ?? near);

  useEffect(() => {
    const start = startRef.current;
    const m = createMap(
      container.current!,
      start ? { center: [start.lng, start.lat], zoom: 14 } : VN_VIEW,
    );
    m.getCanvas().style.cursor = 'crosshair';
    m.on('click', (e) => {
      const p = e.lngLat.wrap();
      onPickRef.current(round(p.lat), round(p.lng));
    });
    // A marker needs no style: show it even if the basemap fails to load (offline).
    m.on('load', () => setMap(m));
    m.once('error', () => setMap(m));
    return () => m.remove();
  }, []);

  useEffect(() => {
    if (!map) return;
    if (!value) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    marker.current ??= new Marker({ element: markerElement(null, 'pick') });
    marker.current.setLngLat([value.lng, value.lat]).addTo(map);
  }, [map, value]);

  return (
    <div
      ref={container}
      className="h-60 w-full overflow-hidden rounded-lg border border-slate-200"
    />
  );
}
