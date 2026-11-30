/**
 * Real-world spreadsheet structures (modelled on the user's own travel workbooks —
 * NOT their data: every value here is invented). One Excel/Google-Sheets workbook:
 *   "Chi tiêu"     a shopping log (no day column) that comes FIRST
 *   "Thống kê"     a monthly cross-tab with "Tổng…" rows (nothing to import)
 *   "Quy Nhơn"     plan: day column filled once per block, bookings above the first day,
 *                  a side "Tổng" cell, a "to try" list under the plan after blank rows,
 *                  category in "Hoạt động 2", maps link in "Vị trí", Đã thanh toán TRUE/FALSE
 *   "Đà Lạt"       times are full date-times, the day column is sparse
 *   "La Gi"        no day column: start/end date-times only, then a packing list
 *   "Gộp"          merged day cells
 *   "Trống"        1000 formatted but empty rows
 */
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createTrip } from '../../store/tripOps';
import { tripSchema } from '../../types/tripSchema';
import { applyImport, assignDate, inferRange } from './apply';
import { guessCategory } from './category';
import { isSummaryTable } from './columns';
import { readPaid, readPayment } from './payment';
import { bestSheet, buildRows, describeSheets } from './pipeline';
import { readCost, readDateTime } from './rows';
import { parseSource } from './sources/index';
import { fillMerges } from './sources/xlsx';
import type { ImportRow, SourceResult } from './types';

// ---------- a tiny xlsx writer for tests ----------

type Cell = string | number | boolean | null | { n: number; s: number } | { g: string };
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const colRef = (i: number) => String.fromCharCode(65 + i);

function cellXml(ref: string, c: Cell): string {
  if (c === null) return '';
  if (typeof c === 'string') return `<c r="${ref}" t="inlineStr"><is><t>${esc(c)}</t></is></c>`;
  if (typeof c === 'boolean') return `<c r="${ref}" t="b"><v>${c ? 1 : 0}</v></c>`;
  if (typeof c === 'number') return `<c r="${ref}"><v>${c}</v></c>`;
  if ('g' in c) return `<c r="${ref}"><v>${c.g}</v></c>`; // raw <v> text, e.g. Google's "3460000.0"
  return `<c r="${ref}" s="${c.s}"><v>${c.n}</v></c>`;
}

function sheetXml(rows: (Cell[] | null)[], merges: string[] = [], blankTail = 0): string {
  const body = rows
    .map((r, i) =>
      r === null
        ? ''
        : `<row r="${i + 1}">${r.map((c, j) => cellXml(`${colRef(j)}${i + 1}`, c)).join('')}</row>`,
    )
    .join('');
  // Google Sheets exports keep formatted-but-empty rows: style only, no value.
  const tail = Array.from(
    { length: blankTail },
    (_, k) => `<row r="${rows.length + k + 1}"><c r="A${rows.length + k + 1}" s="1"/></row>`,
  ).join('');
  const mc = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
    : '';
  return `<worksheet ${NS}><sheetData>${body}${tail}</sheetData>${mc}</worksheet>`;
}

function workbook(sheets: { name: string; xml: string }[]): Uint8Array {
  const files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(
      `<workbook ${NS} xmlns:r="r"><sheets>${sheets
        .map(
          (s, i) =>
            `<sheet state="visible" name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships>${sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join('')}</Relationships>`,
    ),
    // xf 1 = date (14), xf 2 = date-time (22)
    'xl/styles.xml': strToU8(
      `<styleSheet ${NS}><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="22"/></cellXfs></styleSheet>`,
    ),
    // a big image the reader must never inflate
    'xl/media/image1.png': new Uint8Array(300_000),
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(s.xml)));
  return zipSync(files);
}

// Excel serials (1900 system): 46242 = 2026-08-08; + fraction = time of day
const D = (serial: number) => ({ n: serial, s: 1 });
const DT = (serial: number, h: number, m = 0) => ({ n: serial + (h * 60 + m) / 1440, s: 2 });

const PLAN_HEADER = [
  'Ngày',
  'Thời gian',
  'Hoạt động',
  'Hoạt động 2',
  'Vị trí',
  'Chi phí',
  'Đã thanh toán',
  'Ghi chú',
];
const quyNhon: (Cell[] | null)[] = [
  PLAN_HEADER,
  // bookings made before the trip — no day yet
  ['', '', 'Nhà nghỉ Biển Xanh (3N2Đ)', 'Ở', 'Biển Xanh', { g: '600000.0' }, true, 'đã cọc 300000'],
  ['', '08:15', 'Máy bay đi', 'Di chuyển', 'Sân bay A', 1500000, true, ''],
  ['', '', '', '', '', '', false, ''],
  // day 1: date only on the block's first row
  [D(46242), '06:30', 'Xe ra sân bay', 'Di chuyển', '', 90000, true, ''],
  ['', '10:00', 'Bánh mì Bảy Quán', 'Ăn uống', 'Khác', 40000, true, ''],
  // a side total far right of the table must not be read
  ['', '11:00', 'Thuê máy ảnh', 'Đồ dùng', '', 400000, true, '', '', '', 'Tổng', 5000000],
  [
    '',
    '15:00',
    'Kỳ Lạ Beach',
    'Tham quan',
    'https://maps.app.goo.gl/abc123',
    300000,
    false,
    'chuyển khoản',
  ],
  ['', '', '', '', '', '', false, ''],
  // day 2
  [D(46243), '08:00', 'Phở sáng', 'Ăn uống', '', 60000, true, ''],
  ['', '12:00', 'Tổng cộng ngày 2', '', '', 60000, false, ''],
  null,
  null,
  ['', '', '', '', '', '', false, ''],
  // "to try" list under the plan, after ≥ 2 empty rows
  ['', '', 'Quán ốc Ba Lan', 'Ăn uống', '', '', false, ''],
  ['', '', 'Tháp Đôi', 'Tham quan', 'Tháp Đôi, https://maps.app.goo.gl/xyz', '', false, ''],
];

const daLat: (Cell[] | null)[] = [
  [
    'Ngày ',
    'Buổi',
    'Thời gian',
    'Hoạt động',
    'Loại hoạt động',
    'Vị trí',
    'Chi phí',
    'Đã thanh toán',
    'Ghi chú',
  ],
  ['', '', '', 'Homestay Đồi Thông', 'Ở', '', 1200000, true, 'cọc 600000'],
  ['', 'Sáng', DT(46038, 7, 30), 'Tới nơi, taxi về home', 'Di chuyển', '', 80000, true, ''],
  ['', '', DT(46038, 9, 30), 'Cafe sáng', 'Quán cafe', '', 105000, true, ''],
  [D(46038), '', DT(46038, 12), 'Cơm trưa', 'Ăn uống', '', 200000, false, 'chuyển khoản'], // sparse day cell
  ['', 'Chiều', DT(46039, 8), 'Đồi cỏ', 'Tham quan', '', 100000, true, ''],
  ['', '', DT(46039, 19, 30), 'Kem bơ', 'Ăn uống', '', 65000, true, 'chuyển khoản'],
];

const laGi: (Cell[] | null)[] = [
  [
    'Hoạt động',
    'Loại hoạt động',
    'Thời gian bắt đầu',
    'Thời gian kết thúc',
    'Vị trí',
    'Chi phí',
    'Ghi chú',
  ],
  ['Resort Biển (3 ngày 2 đêm)', 'Ở', D(45815), D(45817), 'Resort Biển', { g: '3000000.0' }, ''],
  ['Xe đi La Gi', 'Di chuyển', DT(45815, 9), DT(45815, 12), 'Bến xe', 330000, ''],
  ['Kem chống nắng', 'Đồ dùng', '', '', '', '', ''],
  ['Áo mưa', 'Đồ dùng', '', '', '', '', ''],
  ['quán hải sản', 'Ăn uống', '', '', 'https://maps.app.goo.gl/q1', 500000, '- tôm nướng\n- hàu'],
];

const shopping: (Cell[] | null)[] = [
  [
    'Links mua/sản phẩm',
    'Mua ở',
    'Danh mục',
    'Giá tiền ',
    'Thanh toán bằng',
    'Tháng',
    'Năm',
    'Đã chốt ',
  ],
  [
    'Máy lọc không khí',
    'Khác',
    'điện tử',
    { g: '2990000.0' },
    'Thẻ visa',
    'Tháng 10',
    { g: '2024.0' },
    true,
  ],
  [
    'https://example.vn/product/1?x=1',
    'Shoppe',
    'Gia dụng',
    { g: '128000.0' },
    'Tiền mặt - Thẻ ngân hàng',
    'Tháng 10',
    { g: '2024.0' },
    true,
  ],
];

const summary: (Cell[] | null)[] = [
  ['Cột 1', 'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Năm'],
  ['Người A', 100, 200, 0, 0, 0, 0, 300],
  ['Tổng theo tháng', 100, 200, 0, 0, 0, 0, ''],
  ['Tổng cả năm', '', '', '', '', '', '', 300],
];

const merged: (Cell[] | null)[] = [
  ['Ngày', 'Giờ', 'Hoạt động'],
  [D(46242), '08:00', 'A'],
  ['', '09:00', 'B'],
  ['', '10:00', 'C'],
  [D(46243), '08:00', 'D'],
];

const FILE = workbook([
  { name: 'Chi tiêu', xml: sheetXml(shopping) },
  { name: 'Thống kê', xml: sheetXml(summary) },
  { name: 'Quy Nhơn', xml: sheetXml(quyNhon, [], 1000) },
  { name: 'Đà Lạt', xml: sheetXml(daLat) },
  { name: 'La Gi', xml: sheetXml(laGi) },
  { name: 'Gộp', xml: sheetXml(merged, ['A2:A4']) },
  { name: 'Trống', xml: sheetXml([], [], 1000) },
]);

const source = parseSource({ kind: 'file', name: 'Chuyến đi.xlsx', bytes: FILE }) as Extract<
  SourceResult,
  { kind: 'table' }
>;
const sheetIndex = (name: string) => source.sheets.findIndex((s) => s.name === name);
const rowsOf = (name: string) => buildRows(source, { year: 2026, sheet: sheetIndex(name) });
const byTitle = (rows: ImportRow[], t: string) => rows.find((r) => r.title === t)!;

// ---------- tests ----------

describe('workbook: sheets', () => {
  it('reads every visible sheet with data, never inflating the embedded image', () => {
    expect(source.sheets.map((s) => s.name)).toEqual([
      'Chi tiêu',
      'Thống kê',
      'Quy Nhơn',
      'Đà Lạt',
      'La Gi',
      'Gộp',
    ]); // "Trống" (1000 formatted empty rows) has no data → dropped
  });

  it('flags the monthly summary and opens the most plan-like sheet, not the first', () => {
    const infos = describeSheets(source.sheets, 2026);
    expect(infos.find((i) => i.name === 'Thống kê')!.summary).toBe(true);
    expect(isSummaryTable(source.sheets[sheetIndex('Quy Nhơn')]!.rows)).toBe(false);
    const best = source.sheets[bestSheet(infos)]!.name;
    expect(['Quy Nhơn', 'Đà Lạt', 'La Gi']).toContain(best);
    // header + 2 bookings + 4 (day 1) + 2 (day 2) + 2 ideas; FALSE-only rows don't count
    expect(infos.find((i) => i.name === 'Quy Nhơn')!.contentRows).toBe(11);
  });
});

describe('plan sheet with day blocks ("Quy Nhơn")', () => {
  const rows = rowsOf('Quy Nhơn');

  it('day column inherited within a block; bookings before day 1 keep ticked but need a date', () => {
    expect(byTitle(rows, 'Nhà nghỉ Biển Xanh (3N2Đ)')).toMatchObject({
      date: undefined,
      include: true,
      cost: 600_000, // Google's "600000.0"
      category: 'stay',
      paid: true,
    });
    expect(byTitle(rows, 'Nhà nghỉ Biển Xanh (3N2Đ)').warnings).toContain('no-date');
    expect(byTitle(rows, 'Xe ra sân bay').date).toBe('2026-08-08');
    expect(byTitle(rows, 'Thuê máy ảnh')).toMatchObject({ date: '2026-08-08', cost: 400_000 });
    expect(byTitle(rows, 'Phở sáng').date).toBe('2026-08-09');
  });

  it('the "to try" list after ≥ 2 empty rows does not inherit the last day and starts unticked', () => {
    for (const t of ['Quán ốc Ba Lan', 'Tháp Đôi']) {
      expect(byTitle(rows, t)).toMatchObject({ date: undefined, include: false });
    }
  });

  it('total lines are flagged and unticked; side totals outside the table are never read', () => {
    expect(byTitle(rows, 'Tổng cộng ngày 2')).toMatchObject({ include: false });
    expect(byTitle(rows, 'Tổng cộng ngày 2').warnings).toContain('total-row');
    expect(rows.some((r) => r.title === 'Tổng' || r.cost === 5_000_000)).toBe(false);
  });

  it('category from "Hoạt động 2", maps link out of "Vị trí", "Khác" is not a place', () => {
    expect(byTitle(rows, 'Bánh mì Bảy Quán')).toMatchObject({
      category: 'food',
      placeText: undefined,
    });
    expect(byTitle(rows, 'Thuê máy ảnh').category).toBe('other'); // "Đồ dùng"
    expect(byTitle(rows, 'Kỳ Lạ Beach')).toMatchObject({
      link: 'https://maps.app.goo.gl/abc123',
      placeText: undefined,
      paid: false,
      category: 'sight',
    });
    expect(byTitle(rows, 'Tháp Đôi')).toMatchObject({
      placeText: undefined,
      link: 'https://maps.app.goo.gl/xyz',
    });
  });

  it('import as a new trip: paid rows also become expenses, unpaid stay planned', () => {
    const start = inferRange(rows, '2026-01-01').startDate;
    const r = applyImport(
      assignDate(rows, start),
      { kind: 'new', name: 'Quy Nhơn', startDate: start },
      {
        paidAsExpenses: true,
      },
    );
    if (!r.ok) throw new Error(r.error);
    expect([r.trip.startDate, r.trip.endDate]).toEqual(['2026-08-08', '2026-08-09']);
    const paidSum = 600_000 + 1_500_000 + 90_000 + 40_000 + 400_000 + 60_000;
    expect(r.trip.expenses.reduce((s, e) => s + e.amount, 0)).toBe(paidSum);
    expect(r.expensesAdded).toBe(6);
    // every expense points at the activity it came from
    const ids = new Set(r.trip.days.flatMap((d) => d.activities.map((a) => a.id)));
    expect(r.trip.expenses.every((e) => e.activityId && ids.has(e.activityId))).toBe(true);
    // UI-3: marked as imported, so the Chi tiêu list can label them "từ file"
    expect(r.trip.expenses.every((e) => e.source === 'import')).toBe(true);
    expect(
      r.trip.days.flatMap((d) => d.activities).find((a) => a.title === 'Kỳ Lạ Beach'),
    ).toMatchObject({
      plannedCost: 300_000,
      link: 'https://maps.app.goo.gl/abc123',
    });
    expect(tripSchema.safeParse(r.trip).success).toBe(true);

    // importing the same sheet again into that trip adds nothing twice
    const again = applyImport(
      assignDate(rows, start),
      { kind: 'existing', trip: r.trip, extend: false },
      {
        paidAsExpenses: true,
      },
    );
    if (!again.ok) throw new Error(again.error);
    expect([again.added, again.expensesAdded]).toEqual([0, 0]);
  });

  it('without the option, costs stay planned only', () => {
    const start = inferRange(rows, '2026-01-01').startDate;
    const r = applyImport(assignDate(rows, start), { kind: 'new', name: 'X', startDate: start });
    if (!r.ok) throw new Error(r.error);
    expect(r.trip.expenses).toHaveLength(0);
  });
});

describe('date-time cells and a sparse day column ("Đà Lạt")', () => {
  const rows = rowsOf('Đà Lạt');
  it('the row date comes from its own date-time; times are read; payment from the note', () => {
    expect(byTitle(rows, 'Tới nơi, taxi về home')).toMatchObject({
      date: '2026-01-16',
      startTime: '07:30',
    });
    expect(byTitle(rows, 'Cơm trưa')).toMatchObject({
      date: '2026-01-16',
      startTime: '12:00',
      paid: false,
    });
    expect(byTitle(rows, 'Đồi cỏ')).toMatchObject({ date: '2026-01-17', startTime: '08:00' });
    expect(byTitle(rows, 'Kem bơ')).toMatchObject({ payment: 'transfer', category: 'food' });
    expect(byTitle(rows, 'Cafe sáng').category).toBe('food'); // "Quán cafe"
    expect(byTitle(rows, 'Homestay Đồi Thông')).toMatchObject({ date: undefined, include: true });
    expect(rows.every((r) => !r.warnings.includes('bad-time'))).toBe(true);
  });
});

describe('no day column, start/end date-times ("La Gi")', () => {
  const rows = rowsOf('La Gi');
  it('multi-day stay keeps its start and notes the end; same-day trip gets an end time', () => {
    expect(byTitle(rows, 'Resort Biển (3 ngày 2 đêm)')).toMatchObject({
      date: '2025-06-07',
      cost: 3_000_000,
      note: 'Đến 09/06',
    });
    expect(byTitle(rows, 'Xe đi La Gi')).toMatchObject({
      date: '2025-06-07',
      startTime: '09:00',
      endTime: '12:00',
    });
  });

  it('the packing list and food ideas below do NOT get the trip date and start unticked', () => {
    for (const t of ['Kem chống nắng', 'Áo mưa', 'quán hải sản']) {
      expect(byTitle(rows, t)).toMatchObject({ date: undefined, include: false });
    }
    expect(byTitle(rows, 'quán hải sản')).toMatchObject({
      link: 'https://maps.app.goo.gl/q1',
      note: '- tôm nướng\n- hàu',
    });
  });
});

describe('shopping log and summary sheets', () => {
  it('"Giá tiền"/"Danh mục"/"Thanh toán bằng"/"Đã chốt" headers are recognised', () => {
    const rows = rowsOf('Chi tiêu');
    expect(rows[0]).toMatchObject({
      title: 'Máy lọc không khí',
      cost: 2_990_000,
      payment: 'card',
      paid: true,
      category: 'shopping',
      placeText: undefined, // "Khác"
    });
    // A bare product URL as the name: the URL becomes the link, the shop names the row.
    expect(rows[1]).toMatchObject({
      title: 'Shoppe',
      link: 'https://example.vn/product/1?x=1',
      cost: 128_000,
      payment: 'cash',
    });
    expect(rows.every((r) => r.warnings.includes('no-date'))).toBe(true); // month only → user dates it
  });
});

describe('merged cells', () => {
  it('a merged day cell fills every row of its range', () => {
    expect(rowsOf('Gộp').map((r) => [r.title, r.date])).toEqual([
      ['A', '2026-08-08'],
      ['B', '2026-08-08'],
      ['C', '2026-08-08'],
      ['D', '2026-08-09'],
    ]);
  });

  it('fillMerges clips to the data and ignores absurd ranges', () => {
    const rows = [
      ['x', ''],
      ['', ''],
      ['', ''],
    ];
    fillMerges(rows, ['A1:B9', 'Z1:ZZ99999', 'bad']);
    expect(rows).toEqual([
      ['x', 'x'],
      ['x', 'x'],
      ['x', 'x'],
    ]);
  });
});

describe('cell readers', () => {
  it.each([
    ['3460000.0', 3_460_000],
    ['2458362', 2_458_362],
    ['0.0', undefined],
    ['150k', 150_000],
  ])('readCost(%s)', (raw, v) => expect(readCost(raw).cost).toBe(v));

  it.each([
    ['2026-01-16 07:30', { date: '2026-01-16', time: '07:30', yearGuessed: false }],
    ['2026-01-16', { date: '2026-01-16', time: undefined, yearGuessed: false }],
    ['16/01/2026 7h30', { date: '2026-01-16', time: '07:30', yearGuessed: false }],
    ['10.12', null], // a time column's 10.12 is not 10 December
    ['08:00', null],
  ])('readDateTime(%s)', (raw, out) => expect(readDateTime(raw, 2026)).toEqual(out));

  it('paid / payment', () => {
    expect(['TRUE', 'x', 'Đã trả', 'rồi'].map(readPaid)).toEqual([true, true, true, true]);
    expect(['FALSE', 'chưa', ''].map(readPaid)).toEqual([false, false, undefined]);
    expect(readPayment('Thẻ visa')).toBe('card');
    expect(readPayment('Tiền mặt - Thẻ ngân hàng')).toBe('cash'); // first mentioned
    expect(readPayment('ck qua momo')).toBe('transfer');
    expect(readPayment('ghi chú khác')).toBeUndefined();
  });

  it.each([
    ['Bánh mì Bảy Quán', 'food'], // folded "bay" would be a flight
    ['Máy bay đi', 'move'],
    ['miến khoai lang', 'other'], // folded "lang" would be a mausoleum
    ['Lăng Cô', 'sight'],
    ['An House', 'other'], // folded "an" would be food
    ['https://www.dienmayxanh.com/may-loc', 'other'], // ".com" is not "cơm"
    ['tàu hủ Đà Lạt', 'food'],
    ['Kem chống nắng', 'other'],
    ['an sang pho', 'food'], // typed without diacritics: multi-word phrases still work
  ])('guessCategory(%s) = %s', (t, c) => expect(guessCategory(t)).toBe(c));
});

describe('robustness', () => {
  it('a workbook with no data anywhere is a clear error, not a crash', () => {
    const empty = workbook([{ name: 'A', xml: sheetXml([], [], 50) }]);
    expect(() => parseSource({ kind: 'file', name: 'a.xlsx', bytes: empty })).toThrow(
      /không có dữ liệu/,
    );
  });

  it('every row of every sheet can be imported into a valid trip once dated', () => {
    for (const s of source.sheets) {
      const info = describeSheets([s], 2026)[0]!;
      if (info.summary) continue;
      const rows = buildRows(source, { year: 2026, sheet: sheetIndex(s.name) }).map((r) => ({
        ...r,
        include: !r.warnings.includes('total-row'),
      }));
      const start = inferRange(rows, '2026-03-01').startDate;
      const res = applyImport(
        assignDate(rows, start),
        {
          kind: 'existing',
          trip: createTrip({ name: 'T', startDate: start, endDate: start }),
          extend: true,
        },
        { paidAsExpenses: true },
      );
      if (!res.ok) throw new Error(`${s.name}: ${res.error}`);
      expect(tripSchema.safeParse(res.trip).success).toBe(true);
    }
  });
});
