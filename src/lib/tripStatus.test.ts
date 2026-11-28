import { describe, expect, it } from 'vitest';
import { sortTrips, tripStatus } from './tripStatus';

const t = (startDate: string, endDate: string) => ({ startDate, endDate });

describe('tripStatus', () => {
  const trip = t('2026-12-18', '2026-12-20');

  it('is upcoming before the first day', () => {
    expect(tripStatus(trip, '2026-12-17')).toBe('upcoming');
  });

  it('is ongoing on the first, middle and last day', () => {
    expect(tripStatus(trip, '2026-12-18')).toBe('ongoing');
    expect(tripStatus(trip, '2026-12-19')).toBe('ongoing');
    expect(tripStatus(trip, '2026-12-20')).toBe('ongoing');
  });

  it('is past after the last day', () => {
    expect(tripStatus(trip, '2026-12-21')).toBe('past');
  });
});

describe('sortTrips', () => {
  it('orders ongoing, upcoming (soonest first), past (latest first)', () => {
    const today = '2026-12-01';
    const past1 = t('2026-09-02', '2026-09-05');
    const past2 = t('2026-11-01', '2026-11-03');
    const soon = t('2026-12-18', '2026-12-20');
    const later = t('2027-02-14', '2027-02-17');
    const now = t('2026-11-30', '2026-12-02');
    expect(sortTrips([past1, later, now, past2, soon], today)).toEqual([
      now,
      soon,
      later,
      past2,
      past1,
    ]);
  });

  it('does not mutate the input', () => {
    const list = [t('2027-01-02', '2027-01-03'), t('2027-01-01', '2027-01-02')];
    const copy = [...list];
    sortTrips(list, '2026-12-01');
    expect(list).toEqual(copy);
  });
});
