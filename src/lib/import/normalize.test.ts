import { describe, expect, it } from 'vitest';
import { categoryFromName, guessCategory } from './category';
import { guessMapping, isHeaderRow } from './columns';
import { detectDayOrder, excelSerialToDate, parseDay } from './dates';
import { linesToRows } from './lines';
import { buildRows, planTable } from './pipeline';
import { readCost, tableToRows } from './rows';
import { excelFractionToTime, parseTimes } from './times';

describe('parseDay — ngày kiểu Việt', () => {
  it.each([
    ['2026-03-10', { date: '2026-03-10', yearGuessed: false }],
    ['10/03/2026', { date: '2026-03-10', yearGuessed: false }],
    ['10-3-26', { date: '2026-03-10', yearGuessed: false }],
    ['10/3', { date: '2026-03-10', yearGuessed: true }],
    ['10.3', { date: '2026-03-10', yearGuessed: true }],
    ['Thứ 2, 10/3', { date: '2026-03-10', yearGuessed: true }],
    ['Ngày 15/3', { date: '2026-03-15', yearGuessed: true }], // a date, NOT day 15
    ['5 tháng 3', { date: '2026-03-05', yearGuessed: true }],
    ['Ngày 2', { dayNumber: 2 }],
    ['Day 3', { dayNumber: 3 }],
    ['N1', { dayNumber: 1 }],
    ['ngày thứ 2', { dayNumber: 2 }],
    ['', null],
    ['31/02', { error: true }],
    ['abc', { error: true }],
  ])('%s', (raw, out) => expect(parseDay(raw, 2026)).toEqual(out));

  it('Excel serials only when the column is date-typed', () => {
    expect(parseDay('46091', 2026, true)).toEqual({ date: '2026-03-10', yearGuessed: false });
    expect(parseDay('46091', 2026)).toEqual({ error: true });
    expect(excelSerialToDate(1)).toBe('1899-12-31');
    expect(excelSerialToDate(0)).toBeNull();
  });
});

describe('parseTimes — giờ kiểu Việt', () => {
  it.each([
    ['08:00', '08:00', undefined, ''],
    ['8h', '08:00', undefined, ''],
    ['8h30 Ăn sáng', '08:30', undefined, 'Ăn sáng'],
    ['8g30', '08:30', undefined, ''],
    ['8 giờ tối', '20:00', undefined, ''],
    ['2:30 chiều - 4h', '14:30', '16:00', ''],
    ['08:00 – 09:30 Chợ Đà Lạt', '08:00', '09:30', 'Chợ Đà Lạt'],
    ['8h đến 10h: Hồ Xuân Hương', '08:00', '10:00', 'Hồ Xuân Hương'],
    ['14h~16h', '14:00', '16:00', ''],
    ['12h sáng', '00:00', undefined, ''],
    ['8pm', '20:00', undefined, ''],
    // review PR #13: trưa / đêm / khuya
    ['1h trưa', '13:00', undefined, ''],
    ['11h trưa', '11:00', undefined, ''],
    ['12h trưa', '12:00', undefined, ''],
    ['12h đêm', '00:00', undefined, ''],
    ['11h đêm', '23:00', undefined, ''],
    ['2h đêm', '02:00', undefined, ''],
    ['12h khuya', '00:00', undefined, ''],
    ['11h khuya', '23:00', undefined, ''],
    ['1h30 trưa - 3h', '13:30', '15:00', ''],
  ])('%s', (raw, start, end, rest) => {
    const t = parseTimes(raw);
    expect([t.start, t.end, t.rest]).toEqual([start, end, rest]);
  });

  it('no time: text untouched; cell mode flags it', () => {
    expect(parseTimes('Ngày 2 gia đình')).toEqual({ rest: 'Ngày 2 gia đình' });
    expect(parseTimes('Chợ đêm', true).error).toBe(true);
    expect(parseTimes('25:00', true).error).toBe(true);
  });

  it('decomposed (NFD) input still parses', () => {
    expect(parseTimes('8 giờ tối'.normalize('NFD')).start).toBe('20:00');
  });

  it('Excel time fractions', () => {
    expect(excelFractionToTime(0.375)).toBe('09:00');
    expect(excelFractionToTime(46091.75)).toBe('18:00');
  });
});

describe('category & cost', () => {
  it.each([
    ['Ăn sáng phở Thìn', 'food'],
    ['Bay VN245 HAN-DAD', 'move'],
    ['Nhận phòng khách sạn', 'stay'],
    ['Tham quan Bà Nà', 'sight'],
    ['Chợ đêm mua đặc sản', 'shopping'],
    ['Nghỉ ngơi tự do', 'other'],
  ])('guessCategory(%s) = %s', (t, c) => expect(guessCategory(t)).toBe(c));

  it('explicit category names', () => {
    expect(categoryFromName('Ăn uống')).toBe('food');
    expect(categoryFromName('Di chuyển')).toBe('move');
    expect(categoryFromName('???')).toBeUndefined();
  });

  it('readCost: parseVnd, free text and caps', () => {
    expect(readCost('150k')).toEqual({ cost: 150_000 });
    expect(readCost('1.200.000đ')).toEqual({ cost: 1_200_000 });
    expect(readCost('Miễn phí')).toEqual({});
    expect(readCost('')).toEqual({});
    expect(readCost('đắt lắm')).toEqual({ warning: 'bad-cost' });
    expect(readCost('99999999tr')).toEqual({ warning: 'bad-cost' });
  });
});

describe('columns', () => {
  it('header row: Vietnamese/English, with or without diacritics', () => {
    expect(isHeaderRow(['Ngày', 'Giờ', 'Hoạt động', 'Chi phí'])).toBe(true);
    expect(isHeaderRow(['ngay', 'gio', 'hoat dong'])).toBe(true);
    expect(isHeaderRow(['10/3', '08:00', 'Phở'])).toBe(false);
    const m = guessMapping(
      [['Date', 'Start', 'End', 'Activity', 'Place', 'Cost', 'Notes']],
      true,
      2026,
    );
    expect(m).toEqual(['date', 'start', 'end', 'title', 'place', 'cost', 'note']);
  });

  it('"Giờ" + "Kết thúc" means Giờ is the start', () => {
    expect(guessMapping([['Ngày', 'Giờ', 'Kết thúc', 'Lịch trình']], true, 2026)).toEqual([
      'date',
      'start',
      'end',
      'title',
    ]);
  });

  it('no header: guessed from content', () => {
    const rows = [
      ['10/3', '08:00', 'Ăn sáng ở chợ', '50k'],
      ['10/3', '09:30', 'Tham quan hồ Xuân Hương', '0'],
      ['11/3', '07:00', 'Đi Langbiang', '200k'],
    ];
    expect(guessMapping(rows, false, 2026)).toEqual(['date', 'time', 'title', 'cost']);
  });
});

describe('tableToRows', () => {
  const table = [
    ['Ngày', 'Giờ', 'Hoạt động', 'Địa điểm', 'Chi phí', 'Ghi chú'],
    ['10/3', '08:00 - 09:00', 'Ăn sáng', 'Chợ Đà Lạt', '50k', ''],
    ['', '9h30', 'Tham quan', 'Hồ Xuân Hương', '', 'Đi bộ'], // date inherited
    ['', '', '', '', '', ''], // blank → skipped
    ['11/3', 'sáng sớm', 'Langbiang', '', 'đắt', ''],
  ];

  it('inherits blank day cells, maps fields, flags unreadable cells', () => {
    const plan = planTable(table, 2026);
    const rows = tableToRows(plan.rows, plan.mapping, { hasHeader: true, year: 2026 });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      date: '2026-03-10',
      startTime: '08:00',
      endTime: '09:00',
      title: 'Ăn sáng',
      placeText: 'Chợ Đà Lạt',
      cost: 50_000,
      category: 'food',
    });
    expect(rows[1]).toMatchObject({ date: '2026-03-10', startTime: '09:30', note: 'Đi bộ' });
    expect(rows[2]!.warnings).toEqual(expect.arrayContaining(['bad-time', 'bad-cost']));
    expect(rows.every((r) => r.warnings.includes('year-guessed'))).toBe(true);
  });

  it('a title row above the header is skipped', () => {
    const plan = planTable([['Lịch trình Đà Lạt 3N2Đ'], [], ...table], 2026);
    expect(plan.hasHeader).toBe(true);
    expect(plan.rows[0]![0]).toBe('Ngày');
  });

  it('caps long text to the schema limits and says so', () => {
    const rows = tableToRows(
      [
        ['Hoạt động', 'Ghi chú'],
        ['x'.repeat(600), ''],
      ],
      ['title', 'note'],
      { hasHeader: true, year: 2026 },
    );
    expect(rows[0]!.title).toHaveLength(500);
    expect(rows[0]!.warnings).toContain('truncated');
  });
});

describe('linesToRows — văn bản tự do', () => {
  const text = `Lịch trình Đà Lạt
Ngày 1 – 10/3: Đà Lạt
- 7h30 Ăn sáng bánh căn (50k)
- 9h - 11h Tham quan hồ Xuân Hương
  + đi xe đạp đôi quanh hồ
- tham quan chợ Đà Lạt
Ghi chú: mang áo ấm
Ngày 2
14h Langbiang - 1tr2
Thứ 7
Cà phê Túi Mơ To`;

  it('day headings, timed/untimed activities, continuations, trailing money', () => {
    const rows = linesToRows(text.split('\n'), 2026);
    expect(rows.map((r) => r.title)).toEqual([
      'Lịch trình Đà Lạt',
      'Ăn sáng bánh căn',
      'Tham quan hồ Xuân Hương',
      'tham quan chợ Đà Lạt', // lower-case bullet is an activity, not a note
      'Langbiang',
      'Cà phê Túi Mơ To',
    ]);
    const [intro, breakfast, lake, market, langbiang, cafe] = rows;
    expect(intro!.warnings).toContain('no-date'); // text above the first heading
    expect(intro!.include).toBe(false); // usually the document title: unticked
    expect(breakfast).toMatchObject({ date: '2026-03-10', startTime: '07:30', cost: 50_000 });
    expect(lake).toMatchObject({ startTime: '09:00', endTime: '11:00' });
    expect(lake!.note).toBe('đi xe đạp đôi quanh hồ'); // sub-bullet marker dropped
    expect(market!.note).toBe('mang áo ấm');
    expect(langbiang).toMatchObject({ dayNumber: 2, startTime: '14:00', cost: 1_200_000 });
    expect(cafe).toMatchObject({ dayNumber: 3 }); // "Thứ 7" = 3rd heading
  });

  it('no headings at all → a one-day plan', () => {
    const rows = linesToRows(['8h Phở', '10h Bảo tàng'], 2026);
    expect(rows.map((r) => r.dayNumber)).toEqual([1, 1]);
    expect(rows.every((r) => r.warnings.length === 0)).toBe(true);
  });

  it('year rollover: 30/12 → 2/1 lands in the next year', () => {
    const rows = buildRows(
      { kind: 'lines', lines: ['30/12 Sài Gòn', '8h Bay', '2/1 Hà Nội', '9h Phở'] },
      { year: 2026 },
    );
    expect(rows.map((r) => r.date)).toEqual(['2026-12-30', '2027-01-02']);
  });
});

describe('day order of a column (review PR #13)', () => {
  it('detectDayOrder: m/d only with proof for it and none against', () => {
    expect(detectDayOrder(['3/25/2026', '3/26/2026'])).toBe('mdy');
    expect(detectDayOrder(['25/3/2026', '3/26/2026'])).toBe('dmy'); // mixed → local default
    expect(detectDayOrder(['3/10/2026', '3/11/2026'])).toBe('dmy'); // undecidable → d/m
    expect(detectDayOrder(['10 tháng 3', '2026-03-25', 'Ngày 2', ''])).toBe('dmy');
  });

  it('a US-locale CSV date column is read as m/d end to end', () => {
    const table = [
      ['Date', 'Time', 'Activity'],
      ['3/10/2026', '8:00', 'Pho'],
      ['3/25/2026', '9:00', 'Museum'],
    ];
    const plan = planTable(table, 2026);
    expect(plan.mapping[0]).toBe('date');
    const rows = tableToRows(table, plan.mapping, { hasHeader: true, year: 2026 });
    expect(rows.map((r) => [r.date, r.title])).toEqual([
      ['2026-03-10', 'Pho'],
      ['2026-03-25', 'Museum'],
    ]);
  });

  it('a Vietnamese sheet keeps d/m', () => {
    const table = [
      ['Ngày', 'Giờ', 'Hoạt động'],
      ['3/10/2026', '8h', 'Phở'],
      ['25/10/2026', '9h', 'Bảo tàng'],
    ];
    const rows = tableToRows(table, ['date', 'time', 'title'], { hasHeader: true, year: 2026 });
    expect(rows.map((r) => r.date)).toEqual(['2026-10-03', '2026-10-25']);
  });
});
