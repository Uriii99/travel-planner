import { Marker, type Map } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createMap, markerElement, VN_VIEW, whenBasemapSettles } from './maplibre';

type Point = { lat: number; lng: number };

type Props = {
  /** Currently chosen point, shown as a red marker. */
  value: Point | null;
  /** Where to look when nothing is chosen yet (e.g. other places of the day). */
  near: Point | null;
  onPick: (lat: number, lng: number) => void;
  /** Given: the marker of a chosen point can be dragged; a drag reports the new point here. */
  onMove?: (lat: number, lng: number) => void;
};

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Small map for choosing a point by clicking/tapping (and, with onMove, dragging its pin). */
export default function PickMap({ value, near, onPick, onMove }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map | null>(null);
  const marker = useRef<Marker | null>(null);
  const dragging = useRef(false);
  const onPickRef = useRef(onPick);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onPickRef.current = onPick;
    onMoveRef.current = onMove;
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
      // A tap on the draggable pin itself is not a pick: it would nudge the point to the tap
      // spot, up to ~22 px off (PR #96 review).
      if (marker.current?.getElement().contains(e.originalEvent.target as Node)) return;
      const p = e.lngLat.wrap();
      onPickRef.current(round(p.lat), round(p.lng));
    });
    // A marker needs no style: show it even if the basemap fails to load (offline).
    whenBasemapSettles(m, () => setMap(m));
    return () => m.remove();
  }, []);

  const canMove = !!onMove;
  useEffect(() => {
    if (!map) return;
    if (!value) {
      marker.current?.remove();
      marker.current = null;
      dragging.current = false; // a drag cut short never sends dragend
      return;
    }
    const fresh = !marker.current;
    if (!marker.current) {
      const m = new Marker({ element: markerElement(null, 'pick') });
      m.on('dragstart', () => (dragging.current = true));
      m.on('dragend', () => {
        dragging.current = false;
        const p = m.getLngLat();
        onMoveRef.current?.(round(p.lat), round(p.lng));
      });
      marker.current = m;
    }
    // Dragging needs pointer events on the pin: the static class (pointer-events: none) is
    // swapped for a 44 px drag target only when a move is possible (issue #95).
    const el = marker.current.getElement();
    el.classList.toggle('mk-wrap-static', !canMove);
    el.classList.toggle('mk-wrap-drag', canMove);
    // A value that lands mid-drag (e.g. the address of the previous drop) must not snap the
    // pin back under the finger; the drop reports the new point anyway (PR #96 review).
    // A pin made static mid-drag never sends dragend either; a new pin always needs a point.
    if (!canMove) dragging.current = false;
    marker.current.setDraggable(canMove);
    if (fresh || !dragging.current) marker.current.setLngLat([value.lng, value.lat]);
    // Added once: MapLibre's addTo() first removes the marker, which drops a drag in
    // progress (no dragend, the drop lost) — PR #96 review.
    if (fresh) marker.current.addTo(map);
  }, [map, value, canMove]);

  return (
    <div
      ref={container}
      className="h-60 w-full overflow-hidden rounded-chip border border-slate-200"
    />
  );
}
