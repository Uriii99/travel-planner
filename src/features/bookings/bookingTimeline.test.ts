/**
 * Bookings inside the day timeline (owner-approved mockup booking-timeline.html): which
 * rows a day gets, and where they land between the activities. All data invented.
 */
import { describe, expect, it } from 'vitest';
import type { Booking } from '../../types/trip';
import {
  bookingEventLabel,
  bookingEventsOn,
  mergeTimeline,
  type TimelineItem,
} from './bookingTimeline';

const bk = (over: Partial<Booking> & { id: string }): Booking => ({
  type: 'flight',
  title: over.id,
  start: '2026-12-05T08:30',
  ...over,
});

const keys = (date: string, list: Booking[]) => bookingEventsOn(list, date).map((e) => e.key);

describe('bookingEventsOn', () => {
  it('a hotel gives "Nhận phòng" on arrival and "Trả phòng" on leaving — one booking, two rows', () => {
    const hotel = bk({
      id: 'h',
      type: 'hotel',
      start: '2026-12-05T14:00',
      end: '2026-12-08T11:00',
    });
    const [inRow] = bookingEventsOn([hotel], '2026-12-05');
    const [outRow] = bookingEventsOn([hotel], '2026-12-08');
    expect(inRow).toMatchObject({ kind: 'checkin', time: '14:00' });
    expect(outRow).toMatchObject({ kind: 'checkout', time: '11:00' });
    expect(bookingEventLabel(inRow!)).toBe('Nhận phòng');
    expect(bookingEventLabel(outRow!)).toBe('Trả phòng');
    expect(bookingEventsOn([hotel], '2026-12-06')).toEqual([]); // nights in between: no row
  });

  it('transport gives one row on the departure day only, even with an arrival time', () => {
    const f = bk({ id: 'f', start: '2026-12-05T23:30', end: '2026-12-06T01:10' });
    expect(keys('2026-12-05', [f])).toEqual(['f:go']);
    expect(keys('2026-12-06', [f])).toEqual([]);
  });

  it('sorted by time, date-only first; same minute: check-out, then the ride, then check-in', () => {
    const list = [
      bk({ id: 'plane', start: '2026-12-08T13:00' }),
      bk({ id: 'bus', type: 'bus', start: '2026-12-08T11:00' }),
      bk({ id: 'hotel', type: 'hotel', start: '2026-12-05T14:00', end: '2026-12-08T11:00' }),
      bk({ id: 'tour', type: 'other', start: '2026-12-08' }),
    ];
    expect(keys('2026-12-08', list)).toEqual(['tour:go', 'hotel:out', 'bus:go', 'plane:go']);
    expect(bookingEventsOn(list, '2026-12-08')[0]!.time).toBe('');
  });
});

describe('mergeTimeline', () => {
  const act = (id: string, startTime?: string) => ({ id, startTime });
  const shape = (items: TimelineItem<{ id: string; startTime?: string }>[]) =>
    items.map((i) => (i.kind === 'activity' ? i.activity.id : `[${i.event.key}]`));

  it('a booking lands right after the last activity that starts at or before it', () => {
    const acts = [act('cafe', '07:30'), act('market', '09:00'), act('lunch', '11:00')];
    const events = bookingEventsOn(
      [
        bk({ id: 'hotel', type: 'hotel', start: '2026-12-01T14:00', end: '2026-12-08T11:00' }),
        bk({ id: 'plane', start: '2026-12-08T13:00' }),
      ],
      '2026-12-08',
    );
    expect(shape(mergeTimeline(acts, events))).toEqual([
      'cafe',
      'market',
      'lunch', // 11:00 activity first: ≤ keeps the user's own stop ahead of the booking
      '[hotel:out]',
      '[plane:go]',
    ]);
  });

  it('never reorders the activities, untimed ones do not move a booking, date-only opens the day', () => {
    // user-ordered (not by time), with an untimed stop in the middle
    const acts = [act('a', '10:00'), act('free'), act('b', '08:00'), act('c', '15:00')];
    const events = bookingEventsOn(
      [
        bk({ id: 'tour', type: 'other', start: '2026-12-05' }),
        bk({ id: 'f', start: '2026-12-05T12:00' }),
      ],
      '2026-12-05',
    );
    const merged = mergeTimeline(acts, events);
    expect(shape(merged)).toEqual(['[tour:go]', 'a', 'free', 'b', '[f:go]', 'c']);
    // activities keep their own index (the order number on the card)
    expect(merged.filter((i) => i.kind === 'activity').map((i) => i.index)).toEqual([0, 1, 2, 3]);
  });

  it('a day with bookings but no activities still lists the bookings', () => {
    const events = bookingEventsOn([bk({ id: 'f' })], '2026-12-05');
    expect(shape(mergeTimeline([], events))).toEqual(['[f:go]']);
  });
});
