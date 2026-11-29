import { describe, expect, it } from 'vitest';
import {
  addBooking,
  addChecklistItem,
  applyChecklistTemplate,
  createTrip,
  deleteBooking,
  deleteChecklistItem,
  duplicateTrip,
  updateBooking,
  updateChecklistItem,
} from './tripOps';

const base = () => createTrip({ name: 'Đà Nẵng', startDate: '2026-06-01', endDate: '2026-06-03' });

describe('booking ops (GĐ4)', () => {
  it('add/update/delete booking round-trips through pure trip mutations', () => {
    let t = addBooking(base(), {
      type: 'flight',
      title: 'VN245',
      start: '2026-06-01T08:00',
      code: 'ABC123',
    });
    expect(t.bookings).toHaveLength(1);
    const b = t.bookings[0]!;
    expect(b.id).toBeTruthy();
    expect(b.code).toBe('ABC123');

    t = updateBooking(t, b.id, { title: 'VN247' });
    expect(t.bookings[0]!.title).toBe('VN247');
    expect(t.bookings[0]!.code).toBe('ABC123'); // unchanged fields kept

    t = deleteBooking(t, b.id);
    expect(t.bookings).toHaveLength(0);
  });

  it('addBooking sorts by start time', () => {
    let t = addBooking(base(), { type: 'hotel', title: 'Khách sạn', start: '2026-06-01T14:00' });
    t = addBooking(t, { type: 'flight', title: 'Bay sớm', start: '2026-06-01T08:00' });
    expect(t.bookings.map((b) => b.title)).toEqual(['Bay sớm', 'Khách sạn']);
  });
});

describe('checklist ops (GĐ4)', () => {
  it('add/toggle/delete items with groups', () => {
    let t = addChecklistItem(base(), 'Kem chống nắng', 'Đồ dùng');
    t = addChecklistItem(t, 'Hộ chiếu', 'Giấy tờ');
    expect(t.checklist).toHaveLength(2);
    const first = t.checklist[0]!;
    expect(first.checked).toBe(false);
    expect(first.group).toBe('Đồ dùng');

    t = updateChecklistItem(t, first.id, { checked: true });
    expect(t.checklist[0]!.checked).toBe(true);

    t = deleteChecklistItem(t, first.id);
    expect(t.checklist).toHaveLength(1);
  });

  it('applyChecklistTemplate replaces items and unchecks all', () => {
    let t = addChecklistItem(base(), 'Cũ', 'X');
    t = updateChecklistItem(t, t.checklist[0]!.id, { checked: true });
    t = applyChecklistTemplate(t, [{ text: 'Áo mưa', group: 'Quần áo' }, { text: 'Thuốc say xe' }]);
    expect(t.checklist).toHaveLength(2);
    expect(t.checklist[0]!.text).toBe('Áo mưa');
    expect(t.checklist.every((c) => !c.checked)).toBe(true);
    expect(t.checklist[1]!.group).toBeUndefined();
  });
});

describe('duplicateTrip (GĐ4)', () => {
  it('clones everything with fresh ids, resets statuses, clears expenses', () => {
    let t = base();
    t = addBooking(t, { type: 'flight', title: 'VN245', start: '2026-06-01T08:00' });
    t = addChecklistItem(t, 'Hộ chiếu');
    const copy = duplicateTrip(t);

    expect(copy.id).not.toBe(t.id);
    expect(copy.name).toBe('Đà Nẵng (bản sao)');
    expect(copy.version).toBe(1); // creation sync requires version 1
    expect(copy.days).toHaveLength(t.days.length);
    expect(copy.days.every((d, i) => d.date === t.days[i]!.date)).toBe(true);
    expect(copy.days.every((d, i) => d.id !== t.days[i]!.id)).toBe(true);
    expect(copy.bookings).toHaveLength(1);
    expect(copy.bookings[0]!.id).not.toBe(t.bookings[0]!.id);
    expect(copy.expenses).toHaveLength(0); // chi tiêu không copy — chuyến mới chi mới
    expect(copy.checklist).toHaveLength(1);
    expect(copy.checklist[0]!.checked).toBe(false);
  });

  it('custom name overrides the default suffix', () => {
    const copy = duplicateTrip(base(), 'Bản nhập từ file');
    expect(copy.name).toBe('Bản nhập từ file');
  });
});
