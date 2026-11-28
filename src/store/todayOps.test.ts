import { describe, expect, it } from 'vitest';
import type { Activity, Trip } from '../types/trip';
import {
  addExpense,
  createTrip,
  deleteActivity,
  deleteExpense,
  moveActivityToDay,
  updateExpense,
} from './tripOps';

const act = (over: Partial<Activity>): Activity => ({
  id: over.id ?? crypto.randomUUID(),
  title: 'x',
  category: 'sight',
  status: 'planned',
  ...over,
});

function tripWithDays(): Trip {
  const trip = createTrip({ name: 't', startDate: '2026-03-10', endDate: '2026-03-12' });
  trip.days[0]!.activities = [
    act({ id: 'd1-morning', startTime: '08:00' }),
    act({ id: 'd1-moving', startTime: '10:00' }),
  ];
  trip.days[1]!.activities = [
    act({ id: 'd2-early', startTime: '07:00' }),
    act({ id: 'd2-untimed' }),
  ];
  return trip;
}

describe('moveActivityToDay (dời sang ngày khác)', () => {
  it('moves the activity and inserts it in time order, before the untimed tail', () => {
    const trip = tripWithDays();
    const moved = moveActivityToDay(trip, 'd1-moving', trip.days[1]!.id);
    expect(moved.days[0]!.activities.map((a) => a.id)).toEqual(['d1-morning']);
    // 10:00 slots after d2-early (07:00) but before the untimed activity.
    expect(moved.days[1]!.activities.map((a) => a.id)).toEqual([
      'd2-early',
      'd1-moving',
      'd2-untimed',
    ]);
  });

  it('resets a skipped activity back to planned — moving means "still want to go" (review 1.3)', () => {
    const trip = tripWithDays();
    trip.days[0]!.activities[1]!.status = 'skipped';
    const before = trip.updatedAt;
    const moved = moveActivityToDay(trip, 'd1-moving', trip.days[1]!.id);
    const movedAct = moved.days[1]!.activities.find((a) => a.id === 'd1-moving');
    expect(movedAct?.status).toBe('planned');
    expect(moved.updatedAt >= before).toBe(true);
  });

  it('strips dangling activityId from expenses when the activity is deleted (review 1.8)', () => {
    let trip = tripWithDays();
    trip = addExpense(trip, {
      date: '2026-03-10',
      amount: 50000,
      category: 'food',
      paymentMethod: 'cash',
      activityId: 'd1-moving',
    });
    const next = deleteActivity(trip, 'd1-moving');
    expect(next.expenses[0]!.activityId).toBeUndefined();
    expect(next.expenses[0]!.amount).toBe(50000); // the money record itself survives
  });

  it('no-ops on unknown ids', () => {
    const trip = tripWithDays();
    expect(moveActivityToDay(trip, 'nope', trip.days[1]!.id)).toBe(trip);
  });
});

describe('expense ops', () => {
  it('add / update / delete roundtrip with integer amounts', () => {
    let trip = createTrip({ name: 't', startDate: '2026-03-10', endDate: '2026-03-10' });
    trip = addExpense(trip, {
      date: '2026-03-10',
      amount: 50500,
      category: 'food',
      paymentMethod: 'cash',
      note: 'bún chả',
      activityId: 'd1-moving',
    });
    expect(trip.expenses).toHaveLength(1);
    const e = trip.expenses[0]!;
    expect(e.amount).toBe(50500);
    expect(e.id).toBeTruthy();
    expect(e.createdAt).toBeTruthy();

    trip = updateExpense(trip, e.id, { amount: 55000, paymentMethod: 'transfer' });
    expect(trip.expenses[0]!.amount).toBe(55000);
    expect(trip.expenses[0]!.paymentMethod).toBe('transfer');

    trip = deleteExpense(trip, e.id);
    expect(trip.expenses).toHaveLength(0);
  });
});
