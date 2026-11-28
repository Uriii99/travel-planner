import { describe, expect, it } from 'vitest';
import { getTripPhase } from './tripPhase';

/**
 * All instants are pinned in UTC; the Vietnamese wall clock decides everything.
 * Trip: 2026-03-10 → 2026-03-12 (3 days) unless stated otherwise.
 */
const TRIP = { startDate: '2026-03-10', endDate: '2026-03-12' };
const at = (vnLocal: string) => new Date(`${vnLocal}:00+07:00`);

describe('getTripPhase', () => {
  it('before: counts whole days until the start date', () => {
    expect(getTripPhase(TRIP, at('2026-03-01T12:00'))).toEqual({ phase: 'before', daysUntil: 9 });
    expect(getTripPhase(TRIP, at('2026-03-09T23:59'))).toEqual({ phase: 'before', daysUntil: 1 });
  });

  it('during: first day is dayIndex 0 from its first minute', () => {
    expect(getTripPhase(TRIP, at('2026-03-10T00:00'))).toEqual({
      phase: 'during',
      dayIndex: 0,
      date: '2026-03-10',
    });
    expect(getTripPhase(TRIP, at('2026-03-10T23:59'))).toMatchObject({ dayIndex: 0 });
  });

  it('during: the day flips exactly at 00:00 +07:00', () => {
    expect(getTripPhase(TRIP, at('2026-03-10T23:59'))).toMatchObject({
      dayIndex: 0,
      date: '2026-03-10',
    });
    expect(getTripPhase(TRIP, at('2026-03-11T00:00'))).toMatchObject({
      dayIndex: 1,
      date: '2026-03-11',
    });
  });

  it('during: the last day stays during until its final minute', () => {
    expect(getTripPhase(TRIP, at('2026-03-12T23:59'))).toMatchObject({
      phase: 'during',
      dayIndex: 2,
    });
    expect(getTripPhase(TRIP, at('2026-03-13T00:00'))).toEqual({ phase: 'after' });
  });

  it('one-day trip: before → during → after within the same 24h', () => {
    const one = { startDate: '2026-03-10', endDate: '2026-03-10' };
    expect(getTripPhase(one, at('2026-03-09T23:59'))).toMatchObject({ phase: 'before' });
    expect(getTripPhase(one, at('2026-03-10T00:00'))).toMatchObject({ dayIndex: 0 });
    expect(getTripPhase(one, at('2026-03-10T23:59'))).toMatchObject({ phase: 'during' });
    expect(getTripPhase(one, at('2026-03-11T00:00'))).toEqual({ phase: 'after' });
  });

  it('uses the Vietnamese date, not the device/UTC date', () => {
    // 2026-03-09T17:30:00Z is still Monday afternoon in London but already
    // 00:30 on March 10 in Vietnam — the trip has started for the traveller.
    const utc = new Date('2026-03-09T17:30:00Z');
    expect(getTripPhase(TRIP, utc)).toMatchObject({
      phase: 'during',
      dayIndex: 0,
      date: '2026-03-10',
    });
    // And the reverse: 16:59Z is 23:59 in Vietnam — still the day BEFORE the start.
    expect(getTripPhase(TRIP, new Date('2026-03-09T16:59:00Z'))).toMatchObject({
      phase: 'before',
      daysUntil: 1,
    });
  });

  it('after: once past the end date, always after', () => {
    expect(getTripPhase(TRIP, at('2026-03-20T10:00'))).toEqual({ phase: 'after' });
    expect(getTripPhase(TRIP, at('2027-01-01T00:00'))).toEqual({ phase: 'after' });
  });
});
