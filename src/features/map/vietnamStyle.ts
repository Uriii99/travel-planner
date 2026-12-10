import type { TransformStyleFunction } from 'maplibre-gl';

type Style = ReturnType<TransformStyleFunction>;
type Layer = Style['layers'][number];
type Expr = unknown[];

/**
 * Free vector basemap (OpenStreetMap data), no key or usage limits; attribution comes with it.
 * "bright" is a colourful general-purpose style (parks, water, road classes and POIs in
 * distinct colours), closer to what people read on Google Maps / VietMap than the grey
 * "positron". Same OpenMapTiles schema, so the Vietnamese label rules still apply.
 */
export const BASEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/bright';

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
    name: 'Quần đảo Hoàng Sa (Việt Nam)',
    sub: 'Đặc khu Hoàng Sa, TP. Đà Nẵng',
    // Centred over the archipelago: east of the coast, inside the area box.
    lng: 111.9,
    lat: 16.5,
    kind: 'islands',
  },
  {
    name: 'Quần đảo Trường Sa (Việt Nam)',
    sub: 'Đặc khu Trường Sa, tỉnh Khánh Hòa',
    lng: 114.3,
    lat: 9.9,
    kind: 'islands',
  },
  { name: 'Biển Đông', sub: '', lng: 113.2, lat: 13.2, kind: 'sea' },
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

  // Quiet cartography: small type that grows gently with zoom. The archipelago name sits
  // above the point in bold red; the administrative line hangs below it in small grey.
  const symbol = (id: string, filter: Expr, layout: object, paint: object, maxzoom: number) =>
    ({
      id,
      type: 'symbol',
      source: SOVEREIGNTY_LABEL_SOURCE,
      filter,
      maxzoom,
      layout: {
        'text-max-width': 30,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
        ...layout,
      },
      paint: {
        'text-halo-color': 'rgba(255,255,255,0.85)',
        'text-halo-width': 1.2,
        ...paint,
      },
    }) as Layer;
  const islands: Expr = ['==', ['get', 'kind'], 'islands'];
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
            properties: { name: l.name, sub: l.sub, kind: l.kind },
            geometry: { type: 'Point', coordinates: [l.lng, l.lat] },
          })),
        },
      },
    },
    layers: [
      ...layers,
      symbol(
        'vn-sovereignty-islands',
        islands,
        {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 3, 9, 8, 11.5],
          'text-letter-spacing': 0.02,
          'text-anchor': 'bottom',
          'text-offset': [0, -0.1],
        },
        { 'text-color': '#b91c1c' },
        11,
      ),
      symbol(
        'vn-sovereignty-islands-sub',
        islands,
        {
          'text-field': ['get', 'sub'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 3, 7, 8, 9],
          'text-anchor': 'top',
          'text-offset': [0, 0.1],
        },
        { 'text-color': '#78716c' },
        11,
      ),
      symbol(
        'vn-sovereignty-sea',
        ['==', ['get', 'kind'], 'sea'],
        {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Italic'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10, 8, 13],
          'text-letter-spacing': 0.15,
          'text-anchor': 'center',
        },
        { 'text-color': '#3b6ea5' },
        9,
      ),
    ],
  };
}
