/** Issue #5: 24-hour time logic behind TimeInput — mask, parse, drum index, no AM/PM. */
import { describe, expect, it } from 'vitest';
import { formatTime, joinDateTime, maskTime, nearestIndex, parseTime, splitTime } from './time';

describe('maskTime (typing)', () => {
  it('four digits become HH:MM', () => {
    expect(maskTime('', '1')).toBe('1');
    expect(maskTime('1', '18')).toBe('18:');
    expect(maskTime('18:', '18:3')).toBe('18:3');
    expect(maskTime('18:3', '18:30')).toBe('18:30');
    expect(maskTime('', '1830')).toBe('18:30'); // pasted
  });

  it('a first digit 3–9 is a one-digit hour', () => {
    expect(maskTime('', '9')).toBe('09:');
    expect(maskTime('09:', '09:4')).toBe('09:4');
  });

  it('refuses keystrokes that make hour > 23 or minute > 59', () => {
    expect(maskTime('2', '25')).toBe('2');
    expect(maskTime('18:', '18:7')).toBe('18:');
    expect(maskTime('23:5', '23:59')).toBe('23:59');
    expect(maskTime('23:59', '23:591')).toBe('23:59'); // max 4 digits
  });

  it('deleting back over the colon keeps the hour digits', () => {
    expect(maskTime('18:', '18')).toBe('18');
    expect(maskTime('18', '1')).toBe('1');
  });

  it('letters never get in', () => {
    expect(maskTime('', 'ab')).toBe('');
    expect(maskTime('1', '1h')).toBe('1');
  });
});

describe('parseTime (commit)', () => {
  it.each([
    ['18:30', '18:30'],
    ['1830', '18:30'],
    ['830', '08:30'],
    ['8', '08:00'],
    ['8h', '08:00'],
    ['8h30', '08:30'],
    ['18.30', '18:30'],
    ['0:00', '00:00'],
    ['23:59', '23:59'],
  ])('%s → %s', (raw, want) => expect(parseTime(raw)).toBe(want));

  it('empty is "no time"; impossible values are refused', () => {
    expect(parseTime('  ')).toBe('');
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('18:60')).toBeNull();
    expect(parseTime('6:30 PM')).toBeNull(); // no AM/PM, ever
    // An unfinished minute is not guessed (18:03 or 18:30?).
    expect(parseTime('18:3')).toBeNull();
    expect(parseTime('8h3')).toBeNull();
    expect(parseTime('abc')).toBeNull();
  });
});

describe('drum + helpers', () => {
  it('nearest row to the centre, clamped to the list', () => {
    expect(nearestIndex(0, 44, 24)).toBe(0);
    expect(nearestIndex(44 * 18 + 10, 44, 24)).toBe(18);
    expect(nearestIndex(44 * 18 + 30, 44, 24)).toBe(19);
    expect(nearestIndex(-20, 44, 24)).toBe(0);
    expect(nearestIndex(44 * 40, 44, 24)).toBe(23);
  });

  it('format / split round-trip, 24 h only', () => {
    expect(formatTime(6, 5)).toBe('06:05');
    expect(splitTime('18:30')).toEqual({ h: 18, m: 30 });
    expect(splitTime('6:30')).toBeNull();
    expect(splitTime('24:00')).toBeNull();
  });

  it('joinDateTime builds the booking value; no date → empty', () => {
    expect(joinDateTime('2026-12-01', '06:30')).toBe('2026-12-01T06:30');
    expect(joinDateTime('2026-12-01', '')).toBe('2026-12-01T00:00');
    expect(joinDateTime('', '06:30')).toBe('');
  });
});

describe('maskTime — editing in the middle (review PR #26)', () => {
  it('deleting a digit inside "18:30" does not slide the others ("1:30", not "13:0")', () => {
    expect(maskTime('18:30', '1:30', false)).toBe('1:30');
    expect(maskTime('1:30', '19:30', false)).toBe('19:30'); // then typing 9 in its place
  });
  it('keeps only digits and ":" and at most 5 characters', () => {
    expect(maskTime('18:30', '18h:30', false)).toBe('18:30');
    expect(maskTime('18:30', '128:30', false)).toBe('128:3');
  });
  it('what stays unfinished is caught when leaving the field', () => {
    expect(parseTime('1:30')).toBe('01:30');
    expect(parseTime('128:3')).toBeNull();
  });
});
