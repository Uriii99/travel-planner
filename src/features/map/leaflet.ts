import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { ActivityStatus } from '../../types/trip';

export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const cache = new Map<string, L.DivIcon>();

/** Numbered round marker. Only numbers and fixed class names go into the HTML. */
export function markerIcon(
  label: number | null,
  status: ActivityStatus | 'pick',
  selected = false,
) {
  const key = `${label}|${status}|${selected}`;
  let icon = cache.get(key);
  if (!icon) {
    const cls = `mk mk-${status}${selected ? ' mk-sel' : ''}`;
    icon = L.divIcon({
      className: '',
      html: `<div class="${cls}">${label ?? ''}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      popupAnchor: [0, -14],
    });
    cache.set(key, icon);
  }
  return icon;
}
