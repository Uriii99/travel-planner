import { describe, expect, it } from 'vitest';
import type { Trip } from '../types/trip';
import {
  addActivity,
  createTrip,
  daysLostByRange,
  daysLostByShift,
  deleteActivity,
  moveActivity,
  restoreActivity,
  shiftTripDates,
  sortDayByTime,
  updateActivity,
  updateTripInfo,
} from './tripOps';

const titles = (trip: Trip, dayIndex: number) =>
  trip.days[dayIndex]!.activities.map((a) => a.title);

function sample(): Trip {
  let trip = createTrip({ name: '  Đà Lạt  ', startDate: '2026-12-18', endDate: '2026-12-20' });
  const [d1, d2] = trip.days;
  trip = addActivity(trip, d1!.id, { title: 'A', category: 'sight', startTime: '10:00' });
  trip = addActivity(trip, d1!.id, { title: 'B', category: 'food' });
  trip = addActivity(trip, d1!.id, { title: 'C', category: 'food', startTime: '08:00' });
  trip = addActivity(trip, d2!.id, { title: 'D', category: 'move' });
  return trip;
}

const idOf = (trip: Trip, title: string) =>
  trip.days.flatMap((d) => d.activities).find((a) => a.title === title)!.id;

describe('createTrip', () => {
  it('creates one empty day per date and trims the name', () => {
    const trip = createTrip({ name: '  Đà Lạt  ', startDate: '2026-12-18', endDate: '2026-12-20' });
    expect(trip.name).toBe('Đà Lạt');
    expect(trip.days.map((d) => d.date)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20']);
    expect(trip.version).toBe(1);
  });
});

describe('updateTripInfo', () => {
  it('keeps days and activities whose date is still in range', () => {
    const trip = sample();
    const next = updateTripInfo(trip, {
      name: 'X',
      startDate: '2026-12-17',
      endDate: '2026-12-19',
    });
    expect(next.days.map((d) => d.date)).toEqual(['2026-12-17', '2026-12-18', '2026-12-19']);
    expect(next.days[1]!.id).toBe(trip.days[0]!.id);
    expect(titles(next, 1)).toEqual(['A', 'B', 'C']);
  });

  it('reports days with activities that would be lost', () => {
    const trip = sample();
    expect(daysLostByRange(trip, '2026-12-19', '2026-12-25').map((d) => d.date)).toEqual([
      '2026-12-18',
    ]);
    expect(daysLostByRange(trip, '2026-12-18', '2026-12-19')).toEqual([]);
  });
});

describe('shiftTripDates', () => {
  it('moves the whole plan to new dates, day by day', () => {
    const trip = sample();
    const next = shiftTripDates(trip, {
      name: 'Đà Lạt',
      startDate: '2026-12-25',
      endDate: '2026-12-27',
    });
    expect(next.days.map((d) => d.date)).toEqual(['2026-12-25', '2026-12-26', '2026-12-27']);
    expect(next.days.map((d) => d.id)).toEqual(trip.days.map((d) => d.id));
    expect(titles(next, 0)).toEqual(['A', 'B', 'C']);
    expect(titles(next, 1)).toEqual(['D']);
    expect(daysLostByShift(trip, '2026-12-25', '2026-12-27')).toEqual([]);
  });

  it('adds empty days for a longer range and reports days lost for a shorter one', () => {
    const trip = sample();
    const longer = shiftTripDates(trip, {
      name: 'X',
      startDate: '2027-01-01',
      endDate: '2027-01-04',
    });
    expect(longer.days).toHaveLength(4);
    expect(longer.days[3]!.activities).toEqual([]);
    expect(longer.days[3]!.date).toBe('2027-01-04');
    // one day only: day 2 (with D) would be dropped
    expect(daysLostByShift(trip, '2027-01-01', '2027-01-01').map((d) => d.id)).toEqual([
      trip.days[1]!.id,
    ]);
  });
});

describe('activities', () => {
  it('adds as planned and updates fields', () => {
    let trip = sample();
    expect(trip.days[0]!.activities[0]!.status).toBe('planned');
    trip = updateActivity(trip, idOf(trip, 'A'), { title: 'A2', plannedCost: 50000 });
    expect(trip.days[0]!.activities[0]).toMatchObject({ title: 'A2', plannedCost: 50000 });
  });

  it('deletes', () => {
    const t = sample();
    expect(titles(deleteActivity(t, idOf(t, 'B')), 0)).toEqual(['A', 'C']);
  });

  it('restoreActivity puts a deleted activity back in place; clamps; no duplicates', () => {
    const t = sample();
    const day = t.days[0]!;
    const b = day.activities[1]!;
    const gone = deleteActivity(t, b.id);
    expect(titles(restoreActivity(gone, day.id, 1, b, []), 0)).toEqual(['A', 'B', 'C']);
    expect(titles(restoreActivity(gone, day.id, 99, b, []), 0)).toEqual(['A', 'C', 'B']);
    // Already back (double undo) or day gone: unchanged.
    const back = restoreActivity(gone, day.id, 1, b, []);
    expect(restoreActivity(back, day.id, 1, b, [])).toBe(back);
    expect(restoreActivity(gone, 'no-such-day', 0, b, [])).toBe(gone);
  });

  it('reorders within a day', () => {
    const trip = sample();
    expect(titles(moveActivity(trip, idOf(trip, 'C'), trip.days[0]!.id, 0), 0)).toEqual([
      'C',
      'A',
      'B',
    ]);
  });

  it('moves to another day at an index or the end', () => {
    const trip = sample();
    const d2 = trip.days[1]!.id;
    const atStart = moveActivity(trip, idOf(trip, 'A'), d2, 0);
    expect(titles(atStart, 0)).toEqual(['B', 'C']);
    expect(titles(atStart, 1)).toEqual(['A', 'D']);
    expect(titles(moveActivity(trip, idOf(trip, 'A'), d2), 1)).toEqual(['D', 'A']);
    expect(titles(moveActivity(trip, idOf(trip, 'A'), d2, 99), 1)).toEqual(['D', 'A']);
  });

  it('ignores unknown ids', () => {
    const trip = sample();
    expect(moveActivity(trip, 'nope', trip.days[1]!.id)).toBe(trip);
    expect(moveActivity(trip, idOf(trip, 'A'), 'nope')).toBe(trip);
  });

  it('sorts by time with untimed activities last', () => {
    const trip = sample();
    expect(titles(sortDayByTime(trip, trip.days[0]!.id), 0)).toEqual(['C', 'A', 'B']);
  });
});
