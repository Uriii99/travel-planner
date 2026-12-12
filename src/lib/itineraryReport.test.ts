import { describe, expect, it } from 'vitest';
import { addActivity, addBooking, createTrip } from '../store/tripOps';
import type { Trip } from '../types/trip';
import { fieldForHeader } from './import/columns';
import { formatVnd } from './money';
import { ITINERARY_HEADER, itineraryRows } from './itineraryReport';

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
    expect(col(rows[0]!, 'Thông tin')).toBe('Chưa có hoạt động');
    expect(col(rows[0]!, 'Ghi chú')).toBe('');
    const b = addBooking(t, { type: 'bus', title: 'Xe', start: '2027-01-15T07:00' });
    const bRow = itineraryRows(b).find((r) => col(r, 'Hoạt động') === 'Xe')!;
    expect(col(bRow, 'Link')).toBe('');
  });

  it('a booking price is in "Thông tin", not "Chi phí", so re-import adds no cost (PR #96 review)', () => {
    let t = createTrip({ name: 'Ở', startDate: '2027-01-15', endDate: '2027-01-16' });
    t = addBooking(t, {
      type: 'hotel',
      title: 'Khách sạn A',
      start: '2027-01-15T14:00',
      end: '2027-01-16T12:00',
      cost: 3000000,
    });
    const rows = itineraryRows(t).filter((r) => col(r, 'Hoạt động') === 'Khách sạn A');
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => col(r, 'Chi phí'))).toEqual(['', '']);
    expect(col(rows[0]!, 'Thông tin')).toBe(`đến 16/01 · Giá ${formatVnd(3000000)}`);
    expect(col(rows[1]!, 'Thông tin')).toBe('nhận 15/01');
  });

  it('a trip booking keeps its arrival: same day in "Giờ kết thúc", next day in "Thông tin"', () => {
    let t = createTrip({ name: 'Bay', startDate: '2027-01-15', endDate: '2027-01-16' });
    t = addBooking(t, {
      type: 'flight',
      title: 'VN123',
      start: '2027-01-15T08:00',
      end: '2027-01-15T10:15',
    });
    t = addBooking(t, {
      type: 'bus',
      title: 'Xe đêm',
      start: '2027-01-15T22:00',
      end: '2027-01-16T05:30',
      code: 'AB1',
    });
    const rows = itineraryRows(t);
    const fly = rows.find((r) => col(r, 'Hoạt động') === 'VN123')!;
    expect(col(fly, 'Giờ bắt đầu')).toBe('08:00');
    expect(col(fly, 'Giờ kết thúc')).toBe('10:15');
    const bus = rows.find((r) => col(r, 'Hoạt động') === 'Xe đêm')!;
    expect(col(bus, 'Giờ kết thúc')).toBe('');
    expect(col(bus, 'Thông tin')).toBe('đến 16/01 05:30 · Mã AB1');
  });

  it('a moved link place is exported at its moved point; an unmoved one keeps its link (PR #96 review)', () => {
    let t = createTrip({ name: 'Dời', startDate: '2027-01-15', endDate: '2027-01-15' });
    const place = { name: 'Quán A', lat: 11.9, lng: 108.4, mapsUrl: 'https://maps.app.goo.gl/x' };
    t = addActivity(t, t.days[0]!.id, {
      title: 'Ăn',
      category: 'food',
      status: 'planned',
      place: { ...place, pin: 'moved' },
    } as never);
    t = addActivity(t, t.days[0]!.id, {
      title: 'Uống',
      category: 'food',
      status: 'planned',
      place,
    } as never);
    const rows = itineraryRows(t);
    const moved = rows.find((r) => col(r, 'Hoạt động') === 'Ăn')!;
    expect(col(moved, 'Link')).toBe('https://www.google.com/maps/search/?api=1&query=11.9%2C108.4');
    expect(col(moved, 'Thông tin')).toBe('');
    expect(
      col(
        rows.find((r) => col(r, 'Hoạt động') === 'Uống')!,
        'Link',
      ),
    ).toBe(place.mapsUrl);
  });

  it("an activity's own link: in Link without a place, in Thông tin next to a place (PR #96)", () => {
    let t = createTrip({ name: 'Vé', startDate: '2027-01-15', endDate: '2027-01-15' });
    t = addActivity(t, t.days[0]!.id, {
      title: 'Show',
      category: 'sight',
      status: 'planned',
      link: 'https://ve.vn/abc',
    } as never);
    t = addActivity(t, t.days[0]!.id, {
      title: 'Bảo tàng',
      category: 'sight',
      status: 'planned',
      link: 'https://ve.vn/xyz',
      place: { name: 'Bảo tàng', lat: 11.9, lng: 108.4 },
    } as never);
    const rows = itineraryRows(t);
    const show = rows.find((r) => col(r, 'Hoạt động') === 'Show')!;
    expect(col(show, 'Link')).toBe('https://ve.vn/abc');
    expect(col(show, 'Thông tin')).toBe('');
    const museum = rows.find((r) => col(r, 'Hoạt động') === 'Bảo tàng')!;
    expect(col(museum, 'Link')).toMatch(/^https:\/\/www\.google\.com\/maps\//);
    expect(col(museum, 'Thông tin')).toBe('Link: https://ve.vn/xyz');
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
