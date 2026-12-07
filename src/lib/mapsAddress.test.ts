/**
 * Issue #59: a maps.app.goo.gl link that resolves to
 * `?q=Meek Home, 44 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng` (no coordinates). The name
 * alone finds other homestays; the address is the specific part. Photon answers are the
 * real ones of 07/12/2026 (no house number 44 in OSM: only the street comes back).
 */
import { describe, expect, it } from 'vitest';
import type { Place } from '../types/trip';
import { addressMatch, isRelevant, queryVariants, splitMapsQuery } from './mapsQuery';

const MEEK = splitMapsQuery('Meek Home, 44 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng');
const at = (name: string, address?: string, lat = 11.9365, lng = 108.4586): Place => ({
  name,
  lat,
  lng,
  ...(address ? { address } : {}),
});

describe('issue #59 — the link’s address is searched first', () => {
  it('keeps the house number for the address query', () => {
    expect(MEEK.streetAddress).toBe('44 Khe Sanh');
    expect(MEEK.street).toBe('Khe Sanh');
    expect(queryVariants(MEEK).map((v) => v.text)).toEqual([
      '44 Khe Sanh, Đà Lạt',
      'Meek Home Đà Lạt',
      'Meek Home', // no 4th "street, town" query: the address one returns the street
    ]);
    expect(queryVariants(MEEK)[0]!.kind).toBe('address');
  });

  it('no house number in the link → no address query (the street one stays last)', () => {
    const q = splitMapsQuery('Thiền viện Trúc Lâm, Đà Lạt, Lâm Đồng');
    expect(q.streetAddress).toBeUndefined();
    expect(queryVariants(q).some((v) => v.kind === 'address')).toBe(false);
  });
});

describe('addressMatch — sure only for that number on that street, in that town', () => {
  it('the house itself is sure', () => {
    const house = at('Khe Sanh', '44 Khe Sanh, Xuân Hương, Lâm Đồng', 11.9371, 108.4592);
    expect(addressMatch(MEEK, [house])).toBe(house);
  });

  it('the bare street (what Photon really returns) is NOT the place', () => {
    expect(addressMatch(MEEK, [at('Khe Sanh', 'Xuân Hương, Lâm Đồng')])).toBeNull();
  });

  it('another number, or the same number in another town, is not it', () => {
    expect(addressMatch(MEEK, [at('Khe Sanh', '144 Khe Sanh, Xuân Hương, Lâm Đồng')])).toBeNull();
    expect(addressMatch(MEEK, [at('Khe Sanh', '44 Khe Sanh, Khe Sanh, Quảng Trị')])).toBeNull();
  });

  it('an alley number is not the house number: 5/12 Khe Sanh ≠ 12 Khe Sanh (PR #60 review)', () => {
    const twelve = splitMapsQuery('Meek Home, 12 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng');
    const inAlley = at('Khe Sanh', '5/12 Khe Sanh, Xuân Hương, Lâm Đồng');
    expect(addressMatch(twelve, [inAlley])).toBeNull();
    expect(
      addressMatch(twelve, [at('Khe Sanh', '5-12 Khe Sanh, Xuân Hương, Lâm Đồng')]),
    ).toBeNull();
    // the alley address itself still matches
    const alley = splitMapsQuery('Meek Home, 5/12 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng');
    expect(addressMatch(alley, [inAlley])).toBe(inAlley);
    const house = at('Khe Sanh', '12 Khe Sanh, Xuân Hương, Lâm Đồng');
    expect(addressMatch(twelve, [inAlley, house])).toBe(house);
  });

  it('a number in the NAME is not the house number: "Homestay 44" on Khe Sanh (PR #60 review)', () => {
    const poi = at('Homestay 44', 'Khe Sanh, Xuân Hương, Lâm Đồng');
    expect(addressMatch(MEEK, [poi])).toBeNull();
  });

  it('two different points with that address: unsure', () => {
    const a = at('Khe Sanh', '44 Khe Sanh, Đà Lạt', 11.93, 108.45);
    const b = at('Khe Sanh', '44 Khe Sanh, Đà Lạt', 11.95, 108.47);
    expect(addressMatch(MEEK, [a, b])).toBeNull();
  });
});

describe('isRelevant — no unrelated suggestions', () => {
  it('other Đà Lạt homestays (the issue’s screenshot) are dropped', () => {
    expect(isRelevant(MEEK, at('Dalat Lacasa Homestay', 'Phường 4, Đà Lạt'))).toBe(false);
    expect(isRelevant(MEEK, at('Home Đà Lạt', 'Xuân Hương, Lâm Đồng'))).toBe(false);
  });

  it('the place’s own name stays (a chain’s other branches too: the user decides)', () => {
    expect(isRelevant(MEEK, at('Meek Home Đà Lạt'))).toBe(true);
    expect(isRelevant(MEEK, at('MEEK HOME', 'Hà Nội'))).toBe(true);
  });

  it('the link’s street in the link’s town stays; the same street name elsewhere does not', () => {
    expect(isRelevant(MEEK, at('Khe Sanh', 'Xuân Hương, Lâm Đồng'))).toBe(true);
    expect(isRelevant(MEEK, at('Hồ Khe Sanh', 'Trúc Lâm, Thanh Hóa'))).toBe(false);
  });

  it('a link with a street but no usable town: the street alone proves nothing (PR #60 review)', () => {
    const q = splitMapsQuery('Cafe Mây, 10 Trần Hưng Đạo, Phường 1');
    expect(isRelevant(q, at('Trần Hưng Đạo', 'Hoàn Kiếm, Hà Nội'))).toBe(false);
    expect(isRelevant(q, at('Cafe Mây', 'Huế'))).toBe(true); // its own name still counts
  });

  it('in the link’s town, a shared distinctive word counts: "Tùng Cafe" for "Cà Phê Tùng" (PR #60 review)', () => {
    const q = splitMapsQuery('Cà Phê Tùng, Khu Hòa Bình, Đà Lạt, Lâm Đồng');
    expect(isRelevant(q, at('Tùng Cafe', 'Phường 1, Đà Lạt'))).toBe(true);
    expect(isRelevant(q, at('Tùng Cafe', 'Hoàn Kiếm, Hà Nội'))).toBe(false); // other town
    expect(isRelevant(q, at('Cafe Mây', 'Phường 1, Đà Lạt'))).toBe(false); // only "cafe" shared
    // the town's own words are not distinctive: "Chợ Đà Lạt" ≠ "Hotel Đà Lạt"
    const market = splitMapsQuery('Chợ Đà Lạt, Nguyễn Thị Minh Khai, Phường 1 - Đà Lạt, Lâm Đồng');
    expect(isRelevant(market, at('Hotel Đà Lạt', 'Phường 2, Đà Lạt'))).toBe(false);
  });

  it('names match as whole words; a shared name word only in the link’s town (PR #60 review)', () => {
    const hoa = splitMapsQuery('Hoa, 3 Hai Bà Trưng, Phường 6 - Đà Lạt, Lâm Đồng');
    expect(isRelevant(hoa, at('Khoa Homestay', 'Hoàn Kiếm, Hà Nội'))).toBe(false);
    expect(isRelevant(hoa, at('Hoa Homestay', 'Hoàn Kiếm, Hà Nội'))).toBe(true); // its name
    const hs = splitMapsQuery('Homestay Khe Sanh, 9 Lê Lai, Phường 1 - Đà Lạt, Lâm Đồng');
    expect(isRelevant(hs, at('Khe Sanh', 'Hướng Hóa, Quảng Trị'))).toBe(false);
    expect(isRelevant(hs, at('Khe Sanh', 'Xuân Hương, Đà Lạt'))).toBe(true);
  });

  it('a name of kind words only ("Home") counts only in the link’s town (PR #60 review)', () => {
    const home = splitMapsQuery('Home, 12 Phan Đình Phùng, Phường 1 - Đà Lạt, Lâm Đồng');
    expect(isRelevant(home, at('Home', 'Hoàn Kiếm, Hà Nội'))).toBe(false);
    expect(isRelevant(home, at('Coffee Home', 'Phú Hội, Huế'))).toBe(false);
    expect(isRelevant(home, at('Coffee Home', 'Phường 1, Đà Lạt'))).toBe(true);
  });

  it('a link without a street: only its own name is relevant', () => {
    const q = splitMapsQuery('Thiền viện Trúc Lâm, Đà Lạt, Lâm Đồng');
    expect(isRelevant(q, at('Thiền viện Trúc Lâm', 'Phường 3, Đà Lạt'))).toBe(true);
    expect(isRelevant(q, at('Chùa Linh Phước', 'Trại Mát, Đà Lạt'))).toBe(false);
  });
});
