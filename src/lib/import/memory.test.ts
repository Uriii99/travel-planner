// @vitest-environment jsdom
/**
 * Column mapping memory + the EXAMPLE-style header (invented data). Regression: an import
 * done with an older guesser stored "Bỏ qua" for Vị trí / Hoạt động 2 / Đã thanh toán, and
 * that whole remembered mapping then overrode the newer, correct guess on every import.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { assignDate } from './apply';
import { headerSignature } from './columns';
import { recallMapping, rememberMapping } from './memory';
import { planTable } from './pipeline';
import { tableToRows } from './rows';
import type { ColumnMapping, ImportRow } from './types';

const SHEET = [
  ['Ngày', 'Thời gian', 'Hoạt động', 'Hoạt động 2', 'Vị trí', 'Chi phí', 'Đã thanh toán'],
  ['', '', 'Nhà nghỉ Hoa Sứ (3 ngày 2 đêm)', 'Ở', 'Nhà nghỉ Hoa Sứ Tuy Hòa', '600000', 'TRUE'],
  ['', '08:15', 'Máy bay SG -> TH', 'Di chuyển', 'Nhà ga T1 - Tân Sơn Nhất', '1500000', 'TRUE'],
  ['', '', 'Máy bay TH -> SG', 'Di chuyển', 'Sân bay Tuy Hòa', '1700000', 'FALSE'],
  ['12/04/2026', '10:00', 'Bún cá', 'Ăn uống', 'Quán Bà Tư', '80000', 'TRUE'],
  ['', '14:00', 'Gành Đá Đĩa', 'Tham quan', 'Gành Đá Đĩa', '40000', 'FALSE'],
];

const EXPECTED: ColumnMapping = ['date', 'time', 'title', 'category', 'place', 'cost', 'paid'];

beforeEach(() => localStorage.clear());

describe('EXAMPLE-style header is mapped in full', () => {
  it('guesses place, category and paid columns', () => {
    const plan = planTable(SHEET, 2026);
    expect(plan.hasHeader).toBe(true);
    expect(plan.mapping).toEqual(EXPECTED);
  });

  it('rows carry the place text, category and paid flag into the preview', () => {
    const plan = planTable(SHEET, 2026);
    const rows = tableToRows(plan.rows, plan.mapping, { hasHeader: true, year: 2026 });
    const stay = rows.find((r) => r.title.startsWith('Nhà nghỉ'))!;
    expect(stay).toMatchObject({
      placeText: 'Nhà nghỉ Hoa Sứ Tuy Hòa',
      category: 'stay',
      cost: 600000,
      paid: true,
    });
    const back = rows.find((r) => r.title === 'Máy bay TH -> SG')!;
    expect(back).toMatchObject({ placeText: 'Sân bay Tuy Hòa', category: 'move', paid: false });
    expect(rows.find((r) => r.title === 'Bún cá')).toMatchObject({
      category: 'food',
      date: '2026-04-12',
      paid: true,
    });
    expect(rows.find((r) => r.title === 'Gành Đá Đĩa')).toMatchObject({ category: 'sight' });
  });
});

describe('mapping memory', () => {
  const sig = headerSignature(SHEET[0]!);

  it('ignores the old v1 store that saved whole mappings', () => {
    const stale: ColumnMapping = ['date', 'time', 'title', 'ignore', 'ignore', 'cost', 'ignore'];
    localStorage.setItem(
      'travel-planner:import-mappings',
      JSON.stringify([{ sig, mapping: stale }]),
    );
    expect(recallMapping(sig, EXPECTED)).toEqual(EXPECTED);
    expect(localStorage.getItem('travel-planner:import-mappings')).toBeNull();
  });

  it('keeps only the user corrections, on top of the current guess', () => {
    const user: ColumnMapping = [...EXPECTED];
    user[4] = 'note'; // the user wants "Vị trí" as a note
    rememberMapping(sig, user, EXPECTED);
    expect(recallMapping(sig, EXPECTED)).toEqual(user);
    // A better guess elsewhere later still shows up; only column 4 is pinned.
    const newer: ColumnMapping = [...EXPECTED];
    newer[3] = 'note';
    expect(recallMapping(sig, newer)).toEqual([...newer.slice(0, 4), 'note', ...newer.slice(5)]);
  });

  it('accepting the guess unchanged stores nothing (and forgets an old correction)', () => {
    rememberMapping(sig, ['ignore', ...EXPECTED.slice(1)], EXPECTED);
    rememberMapping(sig, EXPECTED, EXPECTED);
    expect(JSON.parse(localStorage.getItem('travel-planner:import-mappings:v2')!)).toEqual([]);
  });

  it('a different column count or junk in storage falls back to the guess', () => {
    rememberMapping(sig, ['ignore', ...EXPECTED.slice(1)], EXPECTED);
    expect(recallMapping(sig, [...EXPECTED, 'ignore'])).toEqual([...EXPECTED, 'ignore']);
    localStorage.setItem('travel-planner:import-mappings:v2', '{not json');
    expect(recallMapping(sig, EXPECTED)).toEqual(EXPECTED);
  });
});

describe('bulk "Gán ngày"', () => {
  const row = (key: string, over: Partial<ImportRow>): ImportRow => ({
    key,
    include: true,
    title: key,
    category: 'other',
    warnings: ['no-date'],
    ...over,
  });

  it('dates only the chosen undated rows and clears their warning', () => {
    const rows = [
      row('booking', {}),
      row('wishlist', { include: false }),
      row('dated', { date: '2026-04-12', warnings: [] }),
    ];
    const keys = new Set(rows.filter((r) => r.include && !r.date).map((r) => r.key));
    const out = assignDate(rows, '2026-04-11', keys);
    expect(out[0]).toMatchObject({ date: '2026-04-11', warnings: [] });
    expect(out[1]!.date).toBeUndefined();
    expect(out[1]!.warnings).toEqual(['no-date']);
    expect(out[2]).toBe(rows[2]);
  });
});
