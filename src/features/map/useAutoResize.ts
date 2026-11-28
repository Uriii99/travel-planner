import type { Map as LeafletMap } from 'leaflet';
import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

/**
 * Leaflet measures its container once. Re-measure whenever the container changes size
 * (e.g. the mobile map tab becomes visible) and then call `onResize`.
 */
export function useAutoResize(onResize?: (map: LeafletMap) => void) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const observer = new ResizeObserver(() => {
      if (!el.offsetWidth || !el.offsetHeight) return;
      map.invalidateSize();
      onResize?.(map);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [map, onResize]);
}
