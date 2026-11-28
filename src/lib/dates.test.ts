import { describe, expect, it } from 'vitest';
import {
  addDays,
  datesInRange,
  daysBetween,
  formatDateRange,
  formatTimeRange,
  isValidDate,
  todayInVietnam,
  weekdayVi,
} from './dates';

describe('date helpers', () => {
  it('lists every date in range across month and year boundaries', () => {
    expect(datesInRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(datesInRange('2026-02-28', '2026-03-01')).toEqual(['2026-02-28', '2026-03-01']);
    expect(datesInRange('2026-12-18', '2026-12-18')).toEqual(['2026-12-18']);
    expect(datesInRange('2026-12-20', '2026-12-18')).toEqual([]);
  });

  it('adds and diffs days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-18', '2026-12-20')).toBe(2);
  });

  it('validates dates', () => {
    expect(isValidDate('2026-12-18')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('18/12/2026')).toBe(false);
  });

  it('uses Vietnam time for today', () => {
    // 2026-12-18 18:30 UTC = 2026-12-19 01:30 in Vietnam
    expect(todayInVietnam(new Date('2026-12-18T18:30:00Z'))).toBe('2026-12-19');
  });

  it('formats for display', () => {
    expect(formatDateRange('2026-12-18', '2026-12-20')).toBe('18/12 – 20/12/2026');
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('30/12/2026 – 02/01/2027');
    expect(weekdayVi('2026-12-18')).toBe('Thứ 6');
    expect(weekdayVi('2026-12-20')).toBe('Chủ nhật');
    expect(formatTimeRange('07:30', '09:00')).toBe('07:30–09:00');
    expect(formatTimeRange('07:30')).toBe('07:30');
    expect(formatTimeRange()).toBe('');
  });
});
