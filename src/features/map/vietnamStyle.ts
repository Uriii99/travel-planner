import type { TransformStyleFunction } from 'maplibre-gl';

type Style = ReturnType<TransformStyleFunction>;
type Layer = Style['layers'][number];
type Expr = unknown[];

/**
 * Free vector basemap (OpenStreetMap data), no key or usage limits; attribution comes with it.
 * "positron" is a light, low-detail style: the numbered markers and route line stand out,
 * which is all this map is for (turn-by-turn is left to Google Maps).
 */
export const BASEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/** Vietnamese name first, then the romanised name, then the local one. */
export const VI_NAME: Expr = [
  'coalesce',
  ['get', 'name:vi'],
  ['get', 'name:latin'],
  ['get', 'name'],
];

/**
 * Boundaries we draw: land borders only. Maritime lines, disputed lines and lines that only
 * exist as one country's claim are dropped, so no "nine-dash line" or claim circles appear.
 */
const UNDISPUTED: Expr = [
  'all',
  ['!=', ['get', 'maritime'], 1],
  ['!=', ['get', 'disputed'], 1],
  ['!', ['has', 'claimed_by']],
];

export const SOVEREIGNTY_LABEL_SOURCE = 'vn-sovereignty-labels';

/**
 * Our own labels for Vietnam's archipelagos and sea, drawn above the basemap labels.
 * Administrative units as of 1/7/2025 (NQ 1659, 1667/NQ-UBTVQH15).
 */
export const SOVEREIGNTY_LABELS = [
  {
    name: 'Quần đảo Hoàng Sa (Việt Nam)\nĐặc khu Hoàng Sa, TP. Đà Nẵng',
    // Starts at the archipelago's west edge and runs east, so it never covers the coast.
    lng: 111.2,
    lat: 16.5,
    kind: 'islands',
    anchor: 'left',
  },
  {
    name: 'Quần đảo Trường Sa (Việt Nam)\nĐặc khu Trường Sa, tỉnh Khánh Hòa',
    lng: 114.3,
    lat: 9.9,
    kind: 'islands',
    anchor: 'center',
  },
  { name: 'Biển Đông', lng: 113.2, lat: 13.2, kind: 'sea', anchor: 'center' },
] as const;

const SEA_NAMES_REPLACED = ['South China Sea', 'Biển Đông'];

const box = (west: number, south: number, east: number, north: number) => [
  [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ],
];

/** Hoàng Sa and Trường Sa areas (sea only — no mainland coast falls inside). */
export const ARCHIPELAGO_AREAS = {
  type: 'MultiPolygon',
  coordinates: [box(110.9, 15.6, 113.0, 17.3), box(111.3, 6.9, 116.6, 12.0)],
} as const;

/**
 * Inside the archipelagos the OSM data carries settlements of other countries'
 * administrations (e.g. "Sansha" neighbourhoods) and names without a Vietnamese form.
 * There we drop settlement labels and keep only features that have a Vietnamese name.
 * The `place` layer mixes settlements with islands, so islands are judged like other
 * features (shown when they have a Vietnamese name) and every other place class is hidden.
 */
function archipelagoLabelFilter(sourceLayer: string | undefined): Expr {
  const outside = ['!', ['within', ARCHIPELAGO_AREAS]];
  const hasViName = ['has', 'name:vi'];
  const allowedInside =
    sourceLayer === 'place' ? ['all', ['==', ['get', 'class'], 'island'], hasViName] : hasViName;
  return ['any', allowedInside, outside];
}

function isNameExpression(value: unknown): boolean {
  return JSON.stringify(value ?? null).includes('"name');
}

function withFilter(layer: Layer, extra: Expr): Layer {
  if (!('filter' in layer) || layer.filter === undefined)
    return { ...layer, filter: extra } as Layer;
  return { ...layer, filter: ['all', layer.filter, extra] } as unknown as Layer;
}

/**
 * Adapt the basemap for Vietnam: drop disputed/maritime/claim boundaries, label in
 * Vietnamese, and mark Hoàng Sa and Trường Sa as Vietnamese.
 */
export function vietnamizeStyle(style: Style): Style {
  const layers: Layer[] = [];
  for (const layer of style.layers) {
    const sourceLayer = 'source-layer' in layer ? layer['source-layer'] : undefined;
    if (sourceLayer === 'boundary') {
      // Layers that exist only to show disputes are removed outright.
      if (/disputed|claim/i.test(layer.id)) continue;
      // Inside the archipelagos the data has admin lines with no country attached (could be
      // another administration's), so no boundary at all is drawn there.
      layers.push(withFilter(layer, ['all', UNDISPUTED, ['!', ['within', ARCHIPELAGO_AREAS]]]));
      continue;
    }
    let next = layer;
    if (sourceLayer === 'water_name')
      next = withFilter(next, ['!', ['in', ['get', 'name_en'], ['literal', SEA_NAMES_REPLACED]]]);
    if (next.type === 'symbol' && isNameExpression(next.layout?.['text-field'])) {
      next = { ...next, layout: { ...next.layout, 'text-field': VI_NAME } } as Layer;
      next = withFilter(next, archipelagoLabelFilter(sourceLayer));
    }
    layers.push(next);
  }

  const labelFont = (kind: string) => (kind === 'sea' ? ['Noto Sans Italic'] : ['Noto Sans Bold']);
  return {
    ...style,
    sources: {
      ...style.sources,
      [SOVEREIGNTY_LABEL_SOURCE]: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: SOVEREIGNTY_LABELS.map((l) => ({
            type: 'Feature',
            properties: { name: l.name, kind: l.kind, anchor: l.anchor },
            geometry: { type: 'Point', coordinates: [l.lng, l.lat] },
          })),
        },
      },
    },
    layers: [
      ...layers,
      ...(['islands', 'sea'] as const).map((kind): Layer => ({
        id: `vn-sovereignty-${kind}`,
        type: 'symbol',
        source: SOVEREIGNTY_LABEL_SOURCE,
        filter: ['==', ['get', 'kind'], kind],
        maxzoom: kind === 'sea' ? 9 : 11,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': labelFont(kind),
          'text-size': kind === 'sea' ? 15 : 12,
          'text-letter-spacing': kind === 'sea' ? 0.2 : 0.02,
          // Break lines only where the label has "\n", not every ~10 characters.
          'text-max-width': 30,
          'text-anchor': ['get', 'anchor'],
          'text-justify': 'auto',
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': kind === 'sea' ? '#3b6ea5' : '#b91c1c',
          'text-halo-color': 'rgba(255,255,255,0.85)',
          'text-halo-width': 1.5,
        },
      })),
    ],
  };
}
