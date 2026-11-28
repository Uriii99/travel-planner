import { MapContainer, Marker, useMapEvents } from 'react-leaflet';
import { VN_CENTER } from '../../lib/geo';
import { markerIcon } from './leaflet';
import { OsmTiles } from './OsmTiles';
import { useAutoResize } from './useAutoResize';

type Props = {
  /** Currently chosen point, shown as a red marker. */
  value: { lat: number; lng: number } | null;
  /** Where to look when nothing is chosen yet (e.g. other places of the day). */
  near: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
};

/** Small map for choosing a point by clicking/tapping. */
export default function PickMap({ value, near, onPick }: Props) {
  const start = value ?? near;
  return (
    <MapContainer
      center={start ? [start.lat, start.lng] : VN_CENTER}
      zoom={start ? 15 : 5}
      className="h-60 w-full cursor-crosshair rounded-lg border border-slate-200"
    >
      <OsmTiles />
      <ClickHandler onPick={onPick} />
      {value && <Marker position={[value.lat, value.lng]} icon={markerIcon(null, 'pick')} />}
    </MapContainer>
  );
}

function ClickHandler({ onPick }: { onPick: Props['onPick'] }) {
  useAutoResize();
  useMapEvents({
    click: (e) => {
      const p = e.latlng.wrap();
      onPick(round(p.lat), round(p.lng));
    },
  });
  return null;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;
