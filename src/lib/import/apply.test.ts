import { describe, expect, it } from 'vitest';
import { addActivity, createTrip } from '../../store/tripOps';
import type { Trip } from '../../types/trip';
import { tripSchema } from '../../types/tripSchema';
import { annotateForTarget, applyImport, inferRange, isPlaceable, reanchorRows } from './apply';
import { buildRows } from './pipeline';
import { makeRow } from './rows';
import { parseSource } from './sources/index';
import type { ImportRow, SourceResult } from './types';

const row = (over: Partial<ImportRow> & { title: string }): ImportRow => ({
  ...makeRow({ title: over.title }),
  ...over,
});

const trip = (): Trip => {
  let t = createTrip({ name: 'Đà Lạt', startDate: '2026-03-10', endDate: '2026-03-11' });
  t = addActivity(t, t.days[0]!.id, { title: 'Ăn sáng', category: 'food', startTime: '08:00' });
  t = addActivity(t, t.days[0]!.id, { title: 'Chợ đêm', category: 'shopping', startTime: '19:00' });
  return t;
};

describe('applyImport → new trip', () => {
  it('range from real dates; activities in time order; result passes the Worker schema', () => {
    const rows = [
      row({ title: 'Langbiang', date: '2026-03-11', startTime: '14:00', cost: 200_000 }),
      row({ title: 'Phở', date: '2026-03-10', startTime: '08:00' }),
      row({ title: 'Hồ', date: '2026-03-10', startTime: '07:00', placeText: 'Hồ Xuân Hương' }),
    ];
    const r = applyImport(rows, { kind: 'new', name: 'Đà Lạt', startDate: '2030-01-01' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect([r.trip.startDate, r.trip.endDate]).toEqual(['2026-03-10', '2026-03-11']);
    expect(r.trip.days[0]!.activities.map((a) => a.title)).toEqual(['Hồ', 'Phở']);
    expect(r.trip.days[0]!.activities[0]!.note).toBe('Địa điểm: Hồ Xuân Hương');
    expect(r.trip.days[1]!.activities[0]!.plannedCost).toBe(200_000);
    expect(r.added).toBe(3);
    expect(tripSchema.safeParse(r.trip).success).toBe(true);
  });

  it('"Ngày N" rows anchor on the chosen start date', () => {
    const rows = [row({ title: 'A', dayNumber: 1 }), row({ title: 'B', dayNumber: 3 })];
    expect(inferRange(rows, '2026-05-01')).toEqual({
      startDate: '2026-05-01',
      endDate: '2026-05-03',
    });
    const r = applyImport(rows, { kind: 'new', name: 'X', startDate: '2026-05-01' });
    if (!r.ok) throw new Error(r.error);
    expect(r.trip.days.map((d) => d.activities.length)).toEqual([1, 0, 1]);
  });

  it('refuses more than 60 days, and nothing ticked', () => {
    const far = [row({ title: 'A', date: '2026-01-01' }), row({ title: 'B', date: '2026-04-01' })];
    expect(applyImport(far, { kind: 'new', name: 'X', startDate: '2026-01-01' })).toMatchObject({
      ok: false,
    });
    expect(
      applyImport([row({ title: 'A', dayNumber: 1, include: false })], {
        kind: 'new',
        name: 'X',
        startDate: '2026-01-01',
      }),
    ).toMatchObject({ ok: false });
  });
});

describe('applyImport → merge into an existing trip', () => {
  it('adds without touching existing activities; duplicates skipped; time order kept', () => {
    const t = trip();
    const rows = [
      row({ title: 'Cà phê', date: '2026-03-10', startTime: '10:00' }),
      row({ title: 'ăn sáng', date: '2026-03-10', startTime: '08:00' }), // dup (case-insensitive)
    ];
    const target = { kind: 'existing' as const, trip: t, extend: false };
    const annotated = annotateForTarget(rows, target);
    expect(annotated[1]!.warnings).toContain('duplicate');
    expect(annotated[1]!.include).toBe(false); // duplicates start unticked

    const r = applyImport(annotated, target);
    if (!r.ok) throw new Error(r.error);
    expect(r.trip.days[0]!.activities.map((a) => a.title)).toEqual([
      'Ăn sáng',
      'Cà phê',
      'Chợ đêm',
    ]);
    expect(r.trip.days[0]!.activities[0]).toBe(t.days[0]!.activities[0]); // same object: untouched
    expect(t.days[0]!.activities).toHaveLength(2); // input trip unchanged → undo = put it back
    expect(r.trip.id).toBe(t.id);
  });

  it('rows outside the trip dates are blocked unless extending', () => {
    const t = trip();
    const rows = [row({ title: 'Về sớm', date: '2026-03-12' })];
    const blocked = annotateForTarget(rows, { kind: 'existing', trip: t, extend: false });
    expect(blocked[0]!.warnings).toContain('out-of-range');
    expect(isPlaceable(blocked[0]!)).toBe(false);

    const target = { kind: 'existing' as const, trip: t, extend: true };
    const r = applyImport(annotateForTarget(rows, target), target);
    if (!r.ok) throw new Error(r.error);
    expect(r.trip.endDate).toBe('2026-03-12');
    expect(r.trip.days).toHaveLength(3);
    expect(r.trip.days[0]!.activities).toHaveLength(2); // old days keep their plan
  });

  it('day cap: beyond 200 per day are skipped, not saved invalid', () => {
    const t = trip();
    const rows = Array.from({ length: 205 }, (_, i) => row({ title: `Mục ${i}`, dayNumber: 1 }));
    const r = applyImport(rows, { kind: 'existing', trip: t, extend: false });
    if (!r.ok) throw new Error(r.error);
    expect(r.trip.days[0]!.activities).toHaveLength(200);
    expect(r.skipped).toBe(7);
  });
});

describe('end to end: pasted Google Sheets block → trip', () => {
  it('TSV with a title row, merged-style blank day cells, Vietnamese money', () => {
    const pasted = [
      'Lịch trình Huế 2N1Đ',
      'Ngày\tGiờ\tHoạt động\tĐịa điểm\tChi phí',
      '10/3\t8h - 11h\tĐại Nội\tKinh thành Huế\t200k',
      '\t12h\tBún bò\tQuán bà Tuyết\t50.000đ',
      '11/3\t9h\tLăng Tự Đức\t\t150k',
    ].join('\n');
    const src = parseSource({ kind: 'text', text: pasted }) as Exclude<
      SourceResult,
      { kind: 'tripJson' }
    >;
    const rows = buildRows(src, { year: 2026 });
    expect(rows.map((r) => [r.date, r.startTime, r.title, r.cost])).toEqual([
      ['2026-03-10', '08:00', 'Đại Nội', 200_000],
      ['2026-03-10', '12:00', 'Bún bò', 50_000],
      ['2026-03-11', '09:00', 'Lăng Tự Đức', 150_000],
    ]);
    const r = applyImport(rows, { kind: 'new', name: 'Huế', startDate: '2026-01-01' });
    if (!r.ok) throw new Error(r.error);
    expect(r.trip.days.map((d) => d.activities.map((a) => a.title))).toEqual([
      ['Đại Nội', 'Bún bò'],
      ['Lăng Tự Đức'],
    ]);
    expect(r.trip.days[0]!.activities[0]).toMatchObject({ endTime: '11:00', category: 'sight' });
    expect(r.trip.days[0]!.activities[1]!.category).toBe('food');
  });
});

describe('reanchorRows — "Nhập vào ngày này" anchors the paste on the picked day', () => {
  it('headingless plain text (dayNumber 1) lands on the picked day, not the trip start', () => {
    const rows = [
      row({ title: 'Ăn sáng', dayNumber: 1, startTime: '07:00' }),
      row({ title: 'Tham quan', dayNumber: 1, startTime: '09:30' }),
    ];
    const out = reanchorRows(rows, '2026-12-01');
    expect(out.map((r) => [r.date, r.dayNumber])).toEqual([
      ['2026-12-01', undefined],
      ['2026-12-01', undefined],
    ]);
  });

  it('Ngày N rows shift relative to the picked day; explicit dates and undated rows untouched', () => {
    const rows = [
      row({ title: 'Ngày 2', dayNumber: 2 }),
      row({ title: 'Có ngày', date: '2026-11-30', dayNumber: 1 }),
      row({ title: 'Chưa ngày' }),
    ];
    const out = reanchorRows(rows, '2026-12-01');
    expect(out[0]!.date).toBe('2026-12-02');
    expect(out[1]!.date).toBe('2026-11-30');
    expect(out[1]!.dayNumber).toBe(1);
    expect(out[2]!.date).toBeUndefined();
    expect(out[2]!.dayNumber).toBeUndefined();
  });
});
