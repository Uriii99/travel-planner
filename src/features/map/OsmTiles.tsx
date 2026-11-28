import { TileLayer } from 'react-leaflet';
import { TILE_ATTRIBUTION, TILE_URL } from './leaflet';

export function OsmTiles() {
  return <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />;
}
