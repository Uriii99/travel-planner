import { describe, expect, it } from 'vitest';
import { validateBooking } from '../features/bookings/bookingTypes';
import { datesInRange } from '../lib/dates';
import { importTripJson } from '../lib/tripBackup';
import { MAX_NAME_LENGTH, validateTripInput } from '../lib/tripValidation';
import type { Trip } from '../types/trip';
import { bookingEndOk, LIMITS, tripSchema } from '../types/tripSchema';
import {
  addBooking,
  addChecklistItem,
  addExpense,
  applyChecklistTemplate,
  copyName,
  createTrip,
  duplicateTrip,
  missingTemplateItems,
  roomFor,
} from './tripOps';

const base = () => createTrip({ name: 'Huế', startDate: '2026-07-01', endDate: '2026-07-02' });

const withChecklist = (n: number): Trip => ({
  ...base(),
  checklist: Array.from({ length: n }, (_, i) => ({
    id: `c${i}`,
    text: `món ${i}`,
    checked: false,
  })),
});

describe('list caps never exceed the Worker schema (PR #9 review)', () => {
  it('a checklist at the cap refuses new items (same object → no sync churn)', () => {
    const t = withChecklist(LIMITS.checklist);
    expect(roomFor.checklist(t)).toBe(0);
    expect(addChecklistItem(t, 'thêm')).toBe(t);
  });

  it('applying a template fills only the remaining room and the result still validates', () => {
    const t = withChecklist(LIMITS.checklist - 2);
    const items = [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'món 0' }];
    expect(missingTemplateItems(t, items)).toBe(3); // "món 0" is already there
    const next = applyChecklistTemplate(t, items);
    expect(next.checklist).toHaveLength(LIMITS.checklist);
    expect(next.checklist.slice(-2).map((c) => c.text)).toEqual(['a', 'b']);
    expect(tripSchema.safeParse(next).success).toBe(true);
  });

  it('bookings and expenses stop at their caps', () => {
    const fullB: Trip = {
      ...base(),
      bookings: Array.from({ length: LIMITS.bookings }, (_, i) => ({
        id: `b${i}`,
        type: 'other' as const,
        title: 'x',
        start: '2026-07-01',
      })),
    };
    expect(addBooking(fullB, { type: 'bus', title: 'y', start: '2026-07-01' })).toBe(fullB);

    const fullE: Trip = {
      ...base(),
      expenses: Array.from({ length: LIMITS.expenses }, (_, i) => ({
        id: `e${i}`,
        date: '2026-07-01',
        amount: 1,
        category: 'food' as const,
        paymentMethod: 'cash' as const,
        createdAt: 'x',
      })),
    };
    const input = {
      date: '2026-07-01',
      amount: 5,
      category: 'food' as const,
      paymentMethod: 'cash' as const,
    };
    expect(addExpense(fullE, input)).toBe(fullE);
    expect(addExpense(base(), input).expenses).toHaveLength(1); // below the cap: normal
  });
});

describe('booking end vs start across formats', () => {
  it.each([
    ['2026-03-10T14:00', '2026-03-10', true], // same-day date-only check-out
    ['2026-03-10', '2026-03-10T09:00', true],
    ['2026-03-10T14:00', '2026-03-09', false],
    ['2026-03-10', '2026-03-09T23:00', false],
    ['2026-03-10T14:00', '2026-03-10T13:59', false],
    ['2026-03-10T14:00', '2026-03-10T14:00', true],
    ['2026-03-10T14:00', undefined, true],
  ])('start %s, end %s → %s', (start, end, ok) => {
    expect(bookingEndOk(start, end)).toBe(ok);
  });

  it('schema and form agree on the mixed-format same-day case', () => {
    const t = addBooking(base(), {
      type: 'hotel',
      title: 'KS',
      start: '2026-07-01T14:00',
      end: '2026-07-01',
    });
    expect(tripSchema.safeParse(t).success).toBe(true);
    expect(
      validateBooking({
        type: 'hotel',
        title: 'KS',
        start: '2026-07-01T14:00',
        end: '2026-07-01',
        code: '',
        cost: '',
        note: '',
        place: null,
      }),
    ).toBeNull();
  });
});

describe('duplicate name fits the trip form', () => {
  it('long names are cut before the suffix, never past MAX_NAME_LENGTH', () => {
    const long = 'Đ'.repeat(MAX_NAME_LENGTH - 3);
    const name = copyName(long);
    expect(name.length).toBeLessThanOrEqual(MAX_NAME_LENGTH);
    expect(name.endsWith(' (bản sao)')).toBe(true);
    const copy = duplicateTrip({ ...base(), name: long });
    expect(validateTripInput(copy)).toBeNull();
  });

  it('short names are kept whole', () => {
    expect(copyName('Huế')).toBe('Huế (bản sao)');
  });
});

describe('JSON import applies the trip form rules too', () => {
  const json = (t: Trip) => JSON.stringify(t);
  const longTrip = (): Trip => {
    const t = createTrip({ name: 'Dài', startDate: '2026-01-01', endDate: '2026-01-01' });
    const dates = datesInRange('2026-01-01', '2026-03-31'); // 90 days > 60
    return {
      ...t,
      endDate: '2026-03-31',
      days: dates.map((date, i) => ({ id: `d${i}`, date, activities: [] })),
    };
  };

  it('refuses more than MAX_TRIP_DAYS', () => {
    const r = importTripJson(json(longTrip()));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/60 ngày/);
  });

  it('refuses names longer than the form allows', () => {
    const r = importTripJson(json({ ...base(), name: 'x'.repeat(MAX_NAME_LENGTH + 1) }));
    expect(r.ok).toBe(false);
  });

  it.each([
    ['a missing day', (t: Trip) => ({ ...t, days: t.days.slice(0, 1) })],
    ['days out of order', (t: Trip) => ({ ...t, days: [...t.days].reverse() })],
    [
      'a day outside the range',
      (t: Trip) => ({ ...t, days: [t.days[0]!, { ...t.days[1]!, date: '2026-08-01' }] }),
    ],
  ])('refuses %s', (_l, mutate) => {
    const r = importTripJson(json(mutate(base())));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/danh sách ngày/);
  });

  it('still accepts a normal backup', () => {
    expect(importTripJson(json(base())).ok).toBe(true);
  });
});
