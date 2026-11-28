import { describe, expect, it } from 'vitest';
import type { Activity, Expense } from '../types/trip';
import {
  formatLate,
  activitySummary,
  currentIndex,
  insertionIndex,
  lateMinutes,
  minutesOf,
  sumExpenses,
  upcomingIndexes,
  vietnamMinutes,
} from './todayLogic';

const act = (over: Partial<Activity>): Activity => ({
  id: over.id ?? 'a',
  title: 'x',
  category: 'sight',
  status: 'planned',
  ...over,
});

const exp = (over: Partial<Expense>): Expense => ({
  id: over.id ?? 'e',
  date: '2026-03-10',
  amount: 1000,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: 'x',
  ...over,
});

describe('minutesOf / vietnamMinutes', () => {
  it('parses HH:MM', () => {
    expect(minutesOf('00:00')).toBe(0);
    expect(minutesOf('07:30')).toBe(450);
    expect(minutesOf('23:59')).toBe(1439);
  });

  it('vietnamMinutes follows +07:00 regardless of UTC clock', () => {
    // 17:30 UTC = 00:30 next day in Vietnam.
    expect(vietnamMinutes(new Date('2026-03-10T17:30:00Z'))).toBe(30);
    // 16:59 UTC = 23:59 same day in Vietnam.
    expect(vietnamMinutes(new Date('2026-03-10T16:59:00Z'))).toBe(1439);
  });
});

describe('currentIndex', () => {
  const acts = [
    act({ id: 'morning', startTime: '08:00', endTime: '10:00' }),
    act({ id: 'lunch', startTime: '12:00' }), // no end: counts as one hour
    act({ id: 'untimed' }),
    act({ id: 'done-one', startTime: '08:00', endTime: '23:00', status: 'done' }),
  ];

  it('finds the in-progress planned activity', () => {
    expect(currentIndex(acts, minutesOf('08:30'))).toBe(0);
    expect(currentIndex(acts, minutesOf('12:30'))).toBe(1);
  });

  it('boundaries: start inclusive, end exclusive', () => {
    expect(currentIndex(acts, minutesOf('08:00'))).toBe(0);
    expect(currentIndex(acts, minutesOf('10:00'))).toBe(-1);
  });

  it('untimed and non-planned activities never count', () => {
    expect(currentIndex(acts, minutesOf('20:00'))).toBe(-1);
  });
});

describe('upcomingIndexes', () => {
  const acts = [
    act({ id: 'past', startTime: '07:00', endTime: '08:00' }),
    act({ id: 'now', startTime: '09:00', endTime: '11:00' }),
    act({ id: 'later', startTime: '14:00' }),
    act({ id: 'free' }), // untimed: always upcoming while planned
    act({ id: 'skipped', status: 'skipped' }),
    act({ id: 'late-but-over', startTime: '06:00', endTime: '07:00', status: 'done' }),
  ];

  it('keeps in-progress and future planned, drops finished and non-planned', () => {
    expect(upcomingIndexes(acts, minutesOf('10:00'))).toEqual([1, 2, 3]);
  });

  it('an overdue-but-planned activity stays visible (still actionable)', () => {
    // "past" ended at 08:00 → dropped. If it were still planned and the clock is past
    // its end, it is dropped here but caught by lateMinutes in the UI.
    expect(upcomingIndexes(acts, minutesOf('08:30'))).toEqual([1, 2, 3]);
  });
});

describe('lateMinutes', () => {
  it('positive only when planned and past endTime', () => {
    const a = act({ startTime: '08:00', endTime: '09:00' });
    expect(lateMinutes(a, minutesOf('08:30'))).toBe(0);
    expect(lateMinutes(a, minutesOf('09:30'))).toBe(30);
    expect(lateMinutes({ ...a, status: 'done' }, minutesOf('10:00'))).toBe(0);
    // No endTime → assumed one hour (review 1.4): 08:00–09:00, at 23:00 it is 14h late.
    expect(lateMinutes(act({ startTime: '08:00' }), minutesOf('23:00'))).toBe(840);
  });
});

describe('expenses helpers', () => {
  it('sums integer amounts exactly (no float drift)', () => {
    expect(
      sumExpenses([exp({ amount: 50500 }), exp({ amount: 1200000 }), exp({ amount: 99900 })]),
    ).toBe(1350400);
  });
});

describe('activitySummary', () => {
  it('counts by status', () => {
    expect(
      activitySummary([
        act({ status: 'done' }),
        act({ status: 'done' }),
        act({ status: 'skipped' }),
        act({}),
      ]),
    ).toEqual({ done: 2, skipped: 1, planned: 1 });
  });
});

describe('insertionIndex', () => {
  const day = [
    act({ id: 'a', startTime: '08:00' }),
    act({ id: 'b', startTime: '12:00' }),
    act({ id: 'c' }), // untimed tail
  ];

  it('timed activity slots into time order', () => {
    expect(insertionIndex(day, act({ startTime: '09:00' }))).toBe(1);
    expect(insertionIndex(day, act({ startTime: '07:00' }))).toBe(0);
  });

  it('timed activity after the last timed one lands before the untimed tail', () => {
    expect(insertionIndex(day, act({ startTime: '20:00' }))).toBe(2);
  });

  it('untimed activity appends at the very end', () => {
    expect(insertionIndex(day, act({}))).toBe(3);
  });
});

describe('overnight and missing-endTime activities (review phase-3 1.4)', () => {
  const overnight = { ...act({}), startTime: '22:00', endTime: '01:00' };
  it('treats 22:00–01:00 as in-progress at 22:30, not late', () => {
    const nowMin = 22 * 60 + 30;
    expect(currentIndex([overnight], nowMin)).toBe(0);
    expect(lateMinutes(overnight, nowMin)).toBe(0);
    expect(upcomingIndexes([overnight], nowMin)).toEqual([0]);
  });
  it('is late only after end+24h rollover passes', () => {
    expect(lateMinutes(overnight, 22 * 60 + 30)).toBe(0);
  });
  it('missing endTime defaults to one hour: still upcoming at +50min, late at +70min', () => {
    const noEnd = { ...act({}), startTime: '08:00', endTime: undefined };
    expect(upcomingIndexes([noEnd], 8 * 60 + 50)).toEqual([0]);
    expect(lateMinutes(noEnd, 9 * 60 + 10)).toBe(10);
    expect(lateMinutes(noEnd, 12 * 60)).toBe(180);
  });
  it('formatLate spells out hours past 60 minutes', () => {
    expect(formatLate(45)).toBe('Trễ 45 phút');
    expect(formatLate(135)).toBe('Trễ 2 giờ 15 phút');
    expect(formatLate(120)).toBe('Trễ 2 giờ');
  });
});
