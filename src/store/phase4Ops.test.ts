import { describe, expect, it } from 'vitest';
import { tripSchema } from '../types/tripSchema';
import {
  addActivity,
  addBooking,
  addExpense,
  checklistToTemplateItems,
  rekeyTrip,
  updateActivity,
  addChecklistItem,
  applyChecklistTemplate,
  createTrip,
  deleteBooking,
  deleteChecklistItem,
  duplicateTrip,
  moveBookingsAndExpenses,
  unlinkDroppedActivities,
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

  it('applyChecklistTemplate MERGES: keeps existing ticks, appends only missing items', () => {
    let t = addChecklistItem(base(), 'Kem chống nắng', 'Đồ dùng');
    t = updateChecklistItem(t, t.checklist[0]!.id, { checked: true });
    t = applyChecklistTemplate(t, [
      { text: 'kem chống nắng ', group: 'đồ dùng' }, // same item, other case/spacing
      { text: 'Áo mưa', group: 'Quần áo' },
      { text: 'Thuốc say xe' },
      { text: 'Áo mưa', group: 'Quần áo' }, // duplicate inside the template
    ]);
    expect(t.checklist.map((c) => c.text)).toEqual(['Kem chống nắng', 'Áo mưa', 'Thuốc say xe']);
    expect(t.checklist[0]!.checked).toBe(true); // already-packed item untouched
    expect(t.checklist.slice(1).every((c) => !c.checked)).toBe(true);
    expect(t.checklist[2]!.group).toBeUndefined();
  });

  it('applyChecklistTemplate with nothing new returns the same object (no spurious sync)', () => {
    const t = addChecklistItem(base(), 'Hộ chiếu');
    expect(applyChecklistTemplate(t, [{ text: 'Hộ chiếu' }])).toBe(t);
  });

  it('checklistToTemplateItems drops ids/ticks and duplicates', () => {
    let t = addChecklistItem(base(), 'Hộ chiếu', 'Giấy tờ');
    t = addChecklistItem(t, 'hộ chiếu', 'giấy tờ');
    t = addChecklistItem(t, 'Sạc');
    expect(checklistToTemplateItems(t)).toEqual([
      { text: 'Hộ chiếu', group: 'Giấy tờ' },
      { text: 'Sạc' },
    ]);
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
    expect(copy.expenses).toHaveLength(0); // chi tiêu không copy — kế hoạch mới chi mới
    expect(copy.checklist).toHaveLength(1);
    expect(copy.checklist[0]!.checked).toBe(false);
  });

  it('custom name overrides the default suffix', () => {
    const copy = duplicateTrip(base(), 'Bản nhập từ file');
    expect(copy.name).toBe('Bản nhập từ file');
  });

  const withMoney = () => {
    let t = addBooking(base(), {
      type: 'hotel',
      title: 'Meek House',
      start: '2026-06-01T14:00',
      end: '2026-06-03T12:00',
      cost: 1800000,
      code: 'MH-7781',
    });
    const bk = t.bookings[0]!.id;
    t = addExpense(t, {
      date: '2026-06-01',
      amount: 1800000,
      category: 'stay',
      paymentMethod: 'card',
      bookingId: bk,
      spreadDays: 2,
    });
    t = addExpense(t, {
      date: '2026-06-02',
      amount: 120000,
      category: 'food',
      paymentMethod: 'cash',
    });
    return t;
  };

  it('#72 default: booking codes are never copied, prices stay, no expenses', () => {
    const t = withMoney();
    const copy = duplicateTrip(t);
    expect(copy.expenses).toHaveLength(0);
    expect(copy.bookings[0]!.cost).toBe(1800000);
    expect(copy.bookings[0]!.code).toBeUndefined();
  });

  it('#72 keep: only expenses logged from a booking are copied, linked to the copied booking', () => {
    const t = withMoney();
    const copy = duplicateTrip(t, undefined, { keepBookingExpenses: true });
    expect(copy.expenses).toHaveLength(1);
    expect(copy.expenses[0]!.amount).toBe(1800000);
    expect(copy.expenses[0]!.bookingId).toBe(copy.bookings[0]!.id);
    expect(copy.expenses[0]!.bookingId).not.toBe(t.bookings[0]!.id);
    expect(copy.bookings[0]!.code).toBeUndefined();
  });

  it('#72 the original trip keeps its expenses and booking codes', () => {
    const t = withMoney();
    duplicateTrip(t, undefined, { keepBookingExpenses: true });
    expect(t.expenses).toHaveLength(2);
    expect(t.bookings[0]!.code).toBe('MH-7781');
  });

  it('#72 backup restore (rekeyTrip) still keeps booking codes', () => {
    expect(rekeyTrip(withMoney()).bookings[0]!.code).toBe('MH-7781');
  });
});

describe('rekeyTrip (JSON import)', () => {
  it('keeps ALL content (expenses, statuses, journals, ticks) under fresh ids', () => {
    let t = base();
    t = addActivity(t, t.days[0]!.id, { title: 'Bà Nà', category: 'sight', plannedCost: 900_000 });
    const act = t.days[0]!.activities[0]!;
    t = updateActivity(t, act.id, { status: 'done', journal: 'Đẹp' });
    t = addExpense(t, {
      date: '2026-06-01',
      amount: 850_000,
      category: 'ticket',
      paymentMethod: 'card',
      activityId: act.id,
    });
    t = addBooking(t, { type: 'hotel', title: 'KS', start: '2026-06-01T14:00', code: 'X1' });
    t = addChecklistItem(t, 'Hộ chiếu');
    t = updateChecklistItem(t, t.checklist[0]!.id, { checked: true });
    const r = rekeyTrip({ ...t, version: 7 });

    expect(r.id).not.toBe(t.id);
    expect(r.version).toBe(1);
    const ra = r.days[0]!.activities[0]!;
    expect(ra.id).not.toBe(act.id);
    expect(ra.status).toBe('done');
    expect(ra.journal).toBe('Đẹp');
    expect(r.expenses).toHaveLength(1);
    expect(r.expenses[0]!.id).not.toBe(t.expenses[0]!.id);
    expect(r.expenses[0]!.activityId).toBe(ra.id); // link remapped to the new activity id
    expect(r.bookings[0]!.code).toBe('X1');
    expect(r.checklist[0]!.checked).toBe(true);
    expect(tripSchema.safeParse(r).success).toBe(true);
  });

  it('drops an expense link to an activity that does not exist', () => {
    const t = addExpense(base(), {
      date: '2026-06-01',
      amount: 10_000,
      category: 'food',
      paymentMethod: 'cash',
      activityId: 'gone',
    });
    expect(rekeyTrip(t).expenses[0]!.activityId).toBeUndefined();
  });
});

describe('duplicateTrip resets the plan', () => {
  it('statuses back to planned, journals removed, original untouched', () => {
    let t = base();
    t = addActivity(t, t.days[0]!.id, { title: 'A', category: 'food' });
    const id = t.days[0]!.activities[0]!.id;
    t = updateActivity(t, id, { status: 'skipped', journal: 'mưa' });
    const copy = duplicateTrip(t);
    const a = copy.days[0]!.activities[0]!;
    expect(a.status).toBe('planned');
    expect('journal' in a).toBe(false);
    expect(t.days[0]!.activities[0]!.journal).toBe('mưa');
  });
});

describe('unlinkDroppedActivities (#72)', () => {
  it('an expense whose activity is gone loses the link; a live one keeps it', () => {
    let t = base();
    t = addActivity(t, t.days[0]!.id, { title: 'A', category: 'food' });
    t = addActivity(t, t.days[1]!.id, { title: 'B', category: 'food' });
    const [a, b] = [t.days[0]!.activities[0]!.id, t.days[1]!.activities[0]!.id];
    t = addExpense(t, {
      date: '2026-06-01',
      amount: 1,
      category: 'food',
      paymentMethod: 'cash',
      activityId: a,
    });
    t = addExpense(t, {
      date: '2026-06-02',
      amount: 1,
      category: 'food',
      paymentMethod: 'cash',
      activityId: b,
    });
    const kept = t.expenses.map((e) => ({ ...e, activityId: e.activityId }));
    const shorter = { ...t, days: t.days.slice(1) };
    const out = unlinkDroppedActivities({ ...shorter, expenses: kept });
    expect(out.expenses[0]!.activityId).toBeUndefined();
    expect('activityId' in out.expenses[0]!).toBe(false);
    expect(out.expenses[1]!.activityId).toBe(b);
  });
});

describe('moveBookingsAndExpenses (#72 date shift)', () => {
  it('moves dates by a signed offset, keeps clock times and a missing end', () => {
    let t = addBooking(base(), { type: 'bus', title: 'Xe', start: '2026-06-02T06:30' });
    t = addBooking(t, {
      type: 'hotel',
      title: 'KS',
      start: '2026-06-02T14:00',
      end: '2026-06-03T12:00',
    });
    t = addExpense(t, {
      date: '2026-06-02',
      amount: 100000,
      category: 'transport',
      paymentMethod: 'cash',
    });
    const back = moveBookingsAndExpenses(t, -1);
    expect(back.bookings.find((b) => b.title === 'Xe')!.start).toBe('2026-06-01T06:30');
    expect(back.bookings.find((b) => b.title === 'KS')!.end).toBe('2026-06-02T12:00');
    expect(back.bookings.find((b) => b.title === 'Xe')!.end).toBeUndefined();
    expect(back.expenses[0]!.date).toBe('2026-06-01');
  });
});
