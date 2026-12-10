import { describe, expect, it } from 'vitest';
import {
  ARCHIPELAGO_AREAS,
  BASEMAP_STYLE_URL,
  SOVEREIGNTY_LABEL_SOURCE,
  SOVEREIGNTY_LABELS,
  VI_NAME,
  vietnamizeStyle,
} from './vietnamStyle';

type Style = Parameters<typeof vietnamizeStyle>[0];

const style = (layers: unknown[]): Style =>
  ({ version: 8, sources: { openmaptiles: { type: 'vector' } }, layers }) as unknown as Style;

const nameField = ['coalesce', ['get', 'name_en'], ['get', 'name']];

type LooseLayer = { filter?: unknown; layout: Record<string, unknown> };
const layersById = (s: Style) =>
  Object.fromEntries(s.layers.map((l) => [l.id, l])) as unknown as Record<string, LooseLayer>;

describe('vietnamizeStyle', () => {
  const input = style([
    { id: 'background', type: 'background' },
    {
      id: 'boundary_2',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['==', ['get', 'admin_level'], 2],
    },
    { id: 'boundary_nofilter', type: 'line', source: 'openmaptiles', 'source-layer': 'boundary' },
    {
      id: 'boundary_disputed',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['==', ['get', 'disputed'], 1],
    },
    {
      id: 'label_city',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      layout: { 'text-field': nameField, 'text-size': 12 },
    },
    {
      id: 'road_shield',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
      layout: { 'text-field': ['get', 'ref'] },
    },
    {
      id: 'water_name_point_label',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'water_name',
      layout: { 'text-field': nameField },
    },
  ]);
  const out = vietnamizeStyle(input);
  const byId = layersById(out);

  it('removes layers that only draw disputed boundaries', () => {
    expect(byId.boundary_disputed).toBeUndefined();
  });

  it('keeps land borders but filters out maritime, disputed and claimed lines', () => {
    const undisputed = [
      'all',
      [
        'all',
        ['!=', ['get', 'maritime'], 1],
        ['!=', ['get', 'disputed'], 1],
        ['!', ['has', 'claimed_by']],
      ],
      // no admin lines of unknown country inside Hoàng Sa / Trường Sa
      ['!', ['within', ARCHIPELAGO_AREAS]],
    ];
    expect(byId.boundary_2.filter).toEqual(['all', ['==', ['get', 'admin_level'], 2], undisputed]);
    expect(byId.boundary_nofilter.filter).toEqual(undisputed);
  });

  it('labels places in Vietnamese first, leaving non-name labels alone', () => {
    expect(byId.label_city.layout['text-field']).toEqual(VI_NAME);
    expect(byId.label_city.layout['text-size']).toBe(12);
    expect(byId.road_shield.layout['text-field']).toEqual(['get', 'ref']);
  });

  it('inside Hoàng Sa/Trường Sa hides settlement labels and names without a Vietnamese form', () => {
    const outside = ['!', ['within', ARCHIPELAGO_AREAS]];
    // place layer: settlements there belong to other administrations -> never shown there;
    // islands of the same layer are kept when they have a Vietnamese name
    expect(byId.label_city.filter).toEqual([
      'any',
      ['all', ['==', ['get', 'class'], 'island'], ['has', 'name:vi']],
      outside,
    ]);
    // other name labels (reefs, islands, seas): only when they have name:vi
    expect(JSON.stringify(byId.water_name_point_label.filter)).toContain(
      JSON.stringify(['any', ['has', 'name:vi'], outside]),
    );
    // labels without names (road refs) are untouched
    expect(byId.road_shield.filter).toBeUndefined();
  });

  it('covers both archipelagos but not the Vietnamese mainland', () => {
    const [hoangSa, truongSa] = ARCHIPELAGO_AREAS.coordinates.map((poly) => poly[0]);
    const contains = (ring: typeof hoangSa, [lng, lat]: [number, number]) => {
      const lngs = ring!.map((p) => p[0]);
      const lats = ring!.map((p) => p[1]);
      return (
        lng >= Math.min(...lngs) &&
        lng <= Math.max(...lngs) &&
        lat >= Math.min(...lats) &&
        lat <= Math.max(...lats)
      );
    };
    expect(contains(hoangSa, [111.6, 16.53])).toBe(true); // Hoàng Sa
    expect(contains(truongSa, [111.92, 8.64])).toBe(true); // Trường Sa Lớn
    expect(contains(truongSa, [114.33, 10.38])).toBe(true); // Sinh Tồn area
    for (const city of [
      [109.19, 12.24], // Nha Trang
      [108.22, 16.05], // Đà Nẵng
      [107.08, 10.35], // Vũng Tàu
      [117.7, 9.7], // Palawan, Philippines
    ] as [number, number][]) {
      expect(contains(hoangSa, city) || contains(truongSa, city)).toBe(false);
    }
  });

  it('hides the basemap sea name so our own "Biển Đông" is the only one', () => {
    expect(JSON.stringify(byId.water_name_point_label.filter)).toContain('South China Sea');
    expect(byId.water_name_point_label.layout['text-field']).toEqual(VI_NAME);
  });

  it('adds Hoàng Sa and Trường Sa as Vietnamese, drawn on top', () => {
    const source = out.sources[SOVEREIGNTY_LABEL_SOURCE] as unknown as {
      data: { features: { properties: { name: string; sub: string } }[] };
    };
    const names = source.data.features.map((f) => f.properties.name);
    expect(names).toEqual(SOVEREIGNTY_LABELS.map((l) => l.name));
    expect(names[0]).toBe('Quần đảo Hoàng Sa (Việt Nam)');
    expect(names[1]).toBe('Quần đảo Trường Sa (Việt Nam)');
    const subs = source.data.features.map((f) => f.properties.sub);
    expect(subs[0]).toBe('Đặc khu Hoàng Sa, TP. Đà Nẵng');
    expect(subs[1]).toBe('Đặc khu Trường Sa, tỉnh Khánh Hòa');
    expect(out.layers.at(-1)!.id).toMatch(/^vn-sovereignty-/);
    expect(out.layers.at(-2)!.id).toMatch(/^vn-sovereignty-/);
    expect(out.layers.at(-3)!.id).toMatch(/^vn-sovereignty-/);
  });

  it('does not mutate the input style', () => {
    expect(input.layers).toHaveLength(7);
    expect((input.layers[4] as unknown as LooseLayer).layout['text-field']).toBe(nameField);
    expect(input.sources[SOVEREIGNTY_LABEL_SOURCE]).toBeUndefined();
  });
});

// Visual basemap choice (issue: closer to Google Maps look). Same schema, same Vietnamese rules.
describe('basemap style', () => {
  it('uses the OpenFreeMap bright style (free, no key)', () => {
    expect(BASEMAP_STYLE_URL).toBe('https://tiles.openfreemap.org/styles/bright');
  });
});
