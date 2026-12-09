import { describe, expect, it } from 'vitest';
import {
  toBookingInput,
  validateBooking,
  type BookingFormValues,
} from '../features/bookings/bookingTypes';
import { addExpense, createTrip } from '../store/tripOps';
import type { Expense, Trip } from '../types/trip';
import { isValidBookingTime } from '../types/tripSchema';
import { safeFilename } from './download';
import { csvCell, expensesCsv, summaryText } from './expenseReport';
import { budgetLevel, filterExpenses, topExpenses } from './expenseStats';
import { exportTripJson, importTripJson, MAX_BACKUP_BYTES } from './tripBackup';

const exp = (over: Partial<Expense>): Expense => ({
  id: crypto.randomUUID(),
  date: '2026-06-01',
  amount: 10_000,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-06-01T00:00:00.000Z',
  ...over,
});

function tripWithSpend(): Trip {
  let t = createTrip({
    name: 'Đà Lạt',
    startDate: '2026-06-01',
    endDate: '2026-06-02',
    budget: 1_000_000,
  });
  t = addExpense(t, {
    date: '2026-06-01',
    amount: 300_000,
    category: 'food',
    paymentMethod: 'cash',
  });
  t = addExpense(t, {
    date: '2026-06-02',
    amount: 900_000,
    category: 'stay',
    paymentMethod: 'card',
    note: 'KS',
  });
  return t;
}

describe('budgetLevel (thanh ngân sách 80% / 100%)', () => {
  it.each([
    [0, 1000, 'ok'],
    [799, 1000, 'ok'],
    [800, 1000, 'warn'],
    [1000, 1000, 'warn'],
    [1001, 1000, 'over'], // rounded percent would say "100%" — still over
    [1004, 1000, 'over'],
    [500, undefined, 'none'],
    [500, 0, 'none'],
  ] as const)('total %d / budget %s → %s', (total, budget, level) => {
    expect(budgetLevel(total, budget)).toBe(level);
  });
});

describe('topExpenses / filterExpenses', () => {
  it('top n by amount, ties newest first, input untouched', () => {
    const list = [
      exp({ id: 'a', amount: 5 }),
      exp({ id: 'b', amount: 9, createdAt: '2026-06-01T01:00:00.000Z' }),
      exp({ id: 'c', amount: 9, createdAt: '2026-06-01T02:00:00.000Z' }),
    ];
    expect(topExpenses(list, 2).map((e) => e.id)).toEqual(['c', 'b']);
    expect(list.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('every criterion must match; unset means any', () => {
    const list = [
      exp({ id: '1', category: 'food', paymentMethod: 'cash', date: '2026-06-01' }),
      exp({ id: '2', category: 'food', paymentMethod: 'card', date: '2026-06-02' }),
      exp({ id: '3', category: 'stay', paymentMethod: 'cash', date: '2026-06-02' }),
    ];
    const ids = (xs: Expense[]) => xs.map((e) => e.id);
    expect(ids(filterExpenses(list, {}))).toEqual(['1', '2', '3']);
    expect(ids(filterExpenses(list, { category: 'food' }))).toEqual(['1', '2']);
    expect(ids(filterExpenses(list, { paymentMethod: 'cash', date: '2026-06-02' }))).toEqual(['3']);
    expect(filterExpenses(list, { date: '2026-06-03' })).toEqual([]);
  });
});

describe('CSV export', () => {
  it('neutralises formula injection and escapes quotes', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell('-5')).toBe(`"'-5"`);
    expect(csvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(csvCell('bún chả, "ngon"')).toBe(`"bún chả, ""ngon"""`);
    expect(csvCell(-5)).toBe('"-5"'); // numbers are data, not formulas
  });

  it('BOM + header + CRLF rows sorted by date, Vietnamese labels, activity title', () => {
    let t = tripWithSpend();
    t = {
      ...t,
      days: [
        {
          ...t.days[0]!,
          activities: [{ id: 'act1', title: 'Chợ đêm', category: 'food', status: 'done' }],
        },
        t.days[1]!,
      ],
    };
    t = addExpense(t, {
      date: '2026-06-01',
      amount: 50_000,
      category: 'food',
      paymentMethod: 'transfer',
      activityId: 'act1',
    });
    const csv = expensesCsv(t, '2026-06-01');
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe(
      '"Ngày","Danh mục","Thanh toán","Số tiền (VND)","Ghi chú","Hoạt động","Chia (ngày/đêm)","Nhóm"',
    );
    // The list, then one blank row before "TỔNG KẾT".
    expect(lines.indexOf('')).toBe(4);
    expect(lines[1]).toContain('"Ăn uống","Tiền mặt","300000"');
    expect(lines[2]).toContain('"Chuyển khoản","50000","","Chợ đêm"');
    expect(lines[3]).toContain('"2026-06-02","Lưu trú","Thẻ","900000","KS"');
    expect(lines[3]).toMatch(/,"Phát sinh"$/);
  });

  it('group column and a "TỔNG KẾT" block with totals in column D, no formulas', () => {
    let t = tripWithSpend(); // 01–02/06, budget 1tr: 300k food 01/06, 900k stay 02/06
    t = addExpense(t, {
      date: '2026-05-20',
      amount: 2_000_000,
      category: 'transport',
      paymentMethod: 'card',
      note: 'Vé bay',
    });
    t = addExpense(t, {
      date: '2026-05-21',
      amount: 100_000,
      category: 'other',
      paymentMethod: 'cash',
    });
    t = addExpense(t, {
      date: '2026-06-03',
      amount: 40_000,
      category: 'transport',
      paymentMethod: 'cash',
    });
    t = {
      ...t,
      expenses: t.expenses.map((e) => (e.note === 'Vé bay' ? { ...e, fixed: true } : e)),
    };
    const lines = expensesCsv(t, '2026-06-02').slice(1).split('\r\n');
    expect(lines.find((l) => l.includes('Vé bay'))).toMatch(/,"Cố định"$/);
    expect(lines.find((l) => l.includes('"100000"'))).toMatch(/,"Ngoài kế hoạch"$/);
    const tail = lines.slice(lines.indexOf('') + 1);
    expect(tail).toEqual([
      '"TỔNG KẾT (xuất 02/06/2026)"',
      '"Tổng đã chi","","","3340000"',
      '"Ngân sách","","","1000000"',
      '"Còn lại","","","-2340000"',
      '"Cố định (đặt chỗ)","","","2000000"',
      '"Phát sinh trong chuyến","","","1200000"',
      '"Phát sinh mỗi ngày (1 ngày đã qua)","","","300000"',
      '"Ngoài kế hoạch (trước / sau ngày đi)","","","140000"',
      '"  · Trước chuyến","","","100000"',
      '"  · Sau chuyến","","","40000"',
      '"Theo danh mục: Ăn uống","","","300000"',
      '"Theo danh mục: Di chuyển","","","2040000"',
      '"Theo danh mục: Lưu trú","","","900000"',
      '"Theo danh mục: Khác","","","100000"',
      '"Theo thanh toán: Tiền mặt","","","440000"',
      '"Theo thanh toán: Thẻ","","","2900000"',
    ]);
    // After the trip: the average is over all trip days.
    expect(expensesCsv(t, '2026-06-10')).toContain(
      '"Phát sinh mỗi ngày (÷ 2 ngày)","","","600000"',
    );
  });

  it('a spread entry stays ONE row and says over how many days', () => {
    let t = tripWithSpend();
    t = {
      ...t,
      expenses: t.expenses.map((e) => ({ ...e, spreadDays: e.amount === 900_000 ? 3 : undefined })),
    };
    const lines = expensesCsv(t).slice(1).split('\r\n');
    expect(lines.indexOf('')).toBe(1 + t.expenses.length);
    expect(lines.find((l) => l.includes('"900000"'))).toMatch(/,"3","Phát sinh"$/);
    expect(lines.find((l) => l.includes('"300000"'))).toMatch(/,"","Phát sinh"$/);
  });
});

describe('summaryText (Zalo/Messenger)', () => {
  it('shows total, budget overrun, categories and payment split', () => {
    const text = summaryText(tripWithSpend());
    expect(text).toContain('Đà Lạt — tổng chi 1.200.000đ');
    expect(text).toContain('đã dùng 120%, vượt 200.000đ');
    expect(text).toContain('Ăn uống 300k');
    expect(text).toContain('Thẻ 900k');
    expect(text).toContain('Cố định 0đ · Phát sinh 1,2tr · Ngoài kế hoạch 0đ');
  });

  it('under budget says "còn"', () => {
    const t = { ...tripWithSpend(), budget: 2_000_000 };
    expect(summaryText(t)).toContain('còn 800.000đ');
  });
});

describe('JSON backup round-trip (xuất rồi nhập lại)', () => {
  it('import restores the same content under new ids', () => {
    const t = tripWithSpend();
    const r = importTripJson(exportTripJson(t));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.trip.id).not.toBe(t.id);
    expect(r.trip.name).toBe(t.name);
    expect(r.trip.budget).toBe(1_000_000);
    expect(r.trip.expenses.map((e) => e.amount)).toEqual([300_000, 900_000]);
    expect(r.trip.days.map((d) => d.date)).toEqual(t.days.map((d) => d.date));
  });

  it.each([
    ['not JSON', '{oops'],
    ['wrong shape', JSON.stringify({ hello: 'world' })],
    ['float money', JSON.stringify({ ...tripWithSpend(), budget: 1.5 })],
    ['end before start', JSON.stringify({ ...tripWithSpend(), startDate: '2026-06-05' })],
  ])('rejects %s with a Vietnamese message', (_l, text) => {
    const r = importTripJson(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
  });

  it('rejects files over the size cap before parsing', () => {
    expect(importTripJson(' '.repeat(MAX_BACKUP_BYTES + 1)).ok).toBe(false);
  });
});

describe('safeFilename', () => {
  it.each([
    ['Đà Lạt 3N2Đ', 'da-lat-3n2d'],
    ['Phú Quốc / Hè 2026!', 'phu-quoc-he-2026'],
    ['***', 'chuyen-di'],
    ['', 'chuyen-di'],
  ])('%s → %s', (input, out) => expect(safeFilename(input)).toBe(out));
});

describe('booking time + form validation', () => {
  it.each([
    ['2026-06-01', true],
    ['2026-06-01T08:30', true],
    ['2026-06-01T08:30:15', true],
    ['2026-02-30T08:00', false],
    ['2026-06-01T24:00', false],
    ['2026-06-01 08:00', false],
    ['', false],
  ])('isValidBookingTime(%s) = %s', (value, ok) => expect(isValidBookingTime(value)).toBe(ok));

  const v = (over: Partial<BookingFormValues> = {}): BookingFormValues => ({
    type: 'flight',
    title: 'VN245',
    start: '2026-06-01T08:00',
    end: '',
    code: '',
    cost: '',
    note: '',
    place: null,
    ...over,
  });

  it('validates the same rules as the Worker schema', () => {
    expect(validateBooking(v())).toBeNull();
    expect(validateBooking(v({ title: '  ' }))).toMatch(/tên/);
    expect(validateBooking(v({ start: '' }))).toMatch(/bắt đầu/);
    expect(validateBooking(v({ end: '2026-06-01T07:00' }))).toMatch(/sau/);
    expect(validateBooking(v({ cost: 'abc' }))).toMatch(/Giá/);
    expect(validateBooking(v({ cost: '99999999tr' }))).toMatch(/Giá/);
  });

  it('toBookingInput parses Vietnamese money and drops empty optionals', () => {
    expect(toBookingInput(v({ cost: '1tr5', code: ' AB1 ', note: ' ' }))).toEqual({
      type: 'flight',
      title: 'VN245',
      start: '2026-06-01T08:00',
      end: undefined,
      code: 'AB1',
      cost: 1_500_000,
      note: undefined,
      place: undefined,
    });
  });
});
