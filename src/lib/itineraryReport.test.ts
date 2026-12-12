import { describe, expect, it } from 'vitest';
import { addActivity, addBooking, createTrip } from '../store/tripOps';
import type { Trip } from '../types/trip';
import { fieldForHeader } from './import/columns';
import { ITINERARY_HEADER, itineraryCsv, itineraryRows } from './itineraryReport';

const PLACE = { name: 'Cà phê Tùng', lat: 11.94, lng: 108.44, address: 'Đà Lạt' };

function trip(): Trip {
  let t = createTrip({ name: 'Đà Lạt', startDate: '2027-01-15', endDate: '2027-01-16' });
  t = addActivity(t, t.days[1]!.id, {
    title: 'Cà phê Tùng',
    category: 'food',
    startTime: '09:00',
    place: PLACE,
    plannedCost: 50000,
    status: 'planned',
    note: 'ngồi view đồi',
  } as never);
  t = addBooking(t, {
    type: 'bus',
    title: 'Phương Trang chiều đi',
    start: '2027-01-15T00:32',
    cost: 640000,
    place: { name: 'Phương Trang', lat: 10.8, lng: 106.6, address: '66 Hoàng Văn Thụ' },
  });
  t = addBooking(t, {
    type: 'hotel',
    title: 'Meek House ĐL',
    start: '2027-01-15T14:00',
    end: '2027-01-18T12:00',
    code: 'MH1',
    place: { name: 'Meek Home', lat: 11.938, lng: 108.459, address: '44 Khe Sanh' },
  });
  return t;
}

const col = (row: (string | number)[], header: string) =>
  String(row[ITINERARY_HEADER.indexOf(header)] ?? '');

describe('itinerary rows (issue #94)', () => {
  it('TC-001: activities and booking rows, in the screen order (time within a day), hotel in and out as two rows', () => {
    const rows = itineraryRows(trip());
    const day1 = rows.filter((r) => r[0] === 1);
    expect(day1.map((r) => col(r, 'Hoạt động'))).toEqual([
      'Phương Trang chiều đi',
      'Meek House ĐL',
    ]);
    expect(col(day1[1]!, 'Thông tin')).toContain('Mã MH1');
    expect(col(day1[1]!, 'Thông tin')).toContain('đến 18/01');
    const day2 = rows.filter((r) => r[0] === 2);
    expect(col(day2[0]!, 'Hoạt động')).toBe('Cà phê Tùng');
    expect(col(day2[0]!, 'Loại')).toBe('Hoạt động · Ăn uống');
    expect(col(day2[0]!, 'Trạng thái')).toBe('Chưa đi');
  });

  it('TC-006: a booking dated outside the plan is exported too, with no day number', () => {
    let t = trip();
    t = addBooking(t, { type: 'train', title: 'Tàu về', start: '2027-02-01T06:00', cost: 300000 });
    const rows = itineraryRows(t);
    const out = rows.find((r) => col(r, 'Hoạt động') === 'Tàu về')!;
    expect(out).toBeDefined();
    expect(out[0]).toBe('');
    expect(col(out, 'Ngày')).toBe('01/02/2027');
  });

  it('TC-004: an empty day still gets a row; a booking without a place has no link', () => {
    const t = createTrip({ name: 'Trống', startDate: '2027-01-15', endDate: '2027-01-15' });
    const rows = itineraryRows(t);
    expect(rows).toHaveLength(1);
    expect(col(rows[0]!, 'Ghi chú')).toBe('Chưa có hoạt động');
    const b = addBooking(t, { type: 'bus', title: 'Xe', start: '2027-01-15T07:00' });
    const bRow = itineraryRows(b).find((r) => col(r, 'Hoạt động') === 'Xe')!;
    expect(col(bRow, 'Link')).toBe('');
  });

  it('TC-004: a trip with no days exports the header only', () => {
    const t = {
      ...createTrip({ name: 'x', startDate: '2027-01-15', endDate: '2027-01-15' }),
      days: [],
    };
    const csv = itineraryCsv(t);
    expect(csv.split('\r\n')).toHaveLength(1);
    expect(csv).toContain(ITINERARY_HEADER.map((h) => `"${h}"`).join(','));
  });
});

describe('itinerary CSV file (issue #94)', () => {
  it('TC-002: a UTF-8 BOM first, CRLF line ends, cells quoted', () => {
    const csv = itineraryCsv(trip());
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('\r\n');
    expect(csv).toContain('"Phương Trang chiều đi"');
  });

  it('TC-003: a title or note starting with = is neutralised, not a formula', () => {
    let t = trip();
    t = addActivity(t, t.days[0]!.id, {
      title: '=HYPERLINK("https://x.y")',
      category: 'other',
      status: 'planned',
      note: '+1 bạn',
    } as never);
    const csv = itineraryCsv(t);
    expect(csv).toContain(`"'=HYPERLINK(""https://x.y"")"`);
    expect(csv).toContain(`"'+1 bạn"`);
  });

  it('TC-007: the headers are read back by the importer into the same fields', () => {
    expect(fieldForHeader('Ngày')).toBe('date');
    expect(fieldForHeader('Giờ bắt đầu')).toBe('start');
    expect(fieldForHeader('Giờ kết thúc')).toBe('end');
    expect(fieldForHeader('Loại')).toBe('category');
    expect(fieldForHeader('Hoạt động')).toBe('title');
    expect(fieldForHeader('Địa điểm')).toBe('place');
    expect(fieldForHeader('Chi phí')).toBe('cost');
    expect(fieldForHeader('Ghi chú')).toBe('note');
    expect(fieldForHeader('Link')).toBe('link');
    expect(fieldForHeader('Ngày thứ')).toBeUndefined();
    expect(fieldForHeader('Trạng thái')).toBeUndefined();
  });
});
