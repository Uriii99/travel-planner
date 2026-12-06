import { describe, expect, it } from 'vitest';
import { spiderfy } from './spiderfy';

const pt = (id: string, lat: number, lng: number) => ({ id, place: { lat, lng } });

describe('spiderfy', () => {
  it('single stops keep a zero offset and produce no centre dots', () => {
    const r = spiderfy([pt('a', 10, 20), pt('b', 11, 21), pt('c', 12, 22)]);
    expect(r.centres).toEqual([]);
    for (const id of ['a', 'b', 'c']) expect(r.offsets.get(id)).toEqual([0, 0]);
  });

  it('two co-located stops split symmetrically around the centre, wide enough apart', () => {
    const r = spiderfy([pt('a', 10, 20), pt('b', 10, 20)]);
    expect(r.centres).toEqual([{ lat: 10, lng: 20 }]);
    const [ax, ay] = r.offsets.get('a')!;
    const [bx, by] = r.offsets.get('b')!;
    // Opposite sides of the same centre (summed, not negated: +0 !== -0 under Object.is
    // would false-fail a perfectly symmetric vertical pair).
    expect(ax + bx).toBe(0);
    expect(ay + by).toBe(0);
    // Discs are 28 px: centres at least 32 px apart so a little air remains.
    expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThanOrEqual(32);
    // Exact overlap must never survive (the bug this fixes).
    expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(0);
  });

  it('three co-located stops form an even ring and keep neighbour spacing at any count', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const r = spiderfy(ids.map((id) => pt(id, 10, 20)));
    const pos = ids.map((id) => r.offsets.get(id)!);
    // All on the same circle (equal radius).
    const radii = pos.map(([x, y]) => Math.hypot(x, y));
    for (const radius of radii) expect(radius).toBeCloseTo(radii[0]!, 0);
    // Nearest-neighbour distance stays ≥ 32 px even as the ring grows.
    for (let i = 0; i < pos.length; i++)
      for (let j = i + 1; j < pos.length; j++)
        expect(Math.hypot(pos[i]![0] - pos[j]![0], pos[i]![1] - pos[j]![1])).toBeGreaterThanOrEqual(
          31, // rounding to integer pixels can shave off a fraction
        );
  });

  it('groups at different coordinates fan independently; lone stops in between stay put', () => {
    const r = spiderfy([
      pt('a', 10, 20),
      pt('solo', 30, 40),
      pt('b', 10, 20),
      pt('c', 50, 60),
      pt('d', 50, 60),
    ]);
    expect(r.centres).toHaveLength(2);
    expect(r.offsets.get('solo')).toEqual([0, 0]);
    expect(r.offsets.get('a')).not.toEqual([0, 0]);
    expect(r.offsets.get('b')).not.toEqual([0, 0]);
    expect(r.offsets.get('c')).not.toEqual([0, 0]);
  });

  it('every point gets an offset entry, even in mixed input', () => {
    const r = spiderfy([pt('a', 10, 20), pt('b', 10, 20), pt('c', 11, 21)]);
    expect(r.offsets.size).toBe(3);
  });
});
