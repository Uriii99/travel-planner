import { describe, expect, it } from 'vitest';
import { formatVnd, formatVndShort, parseVnd } from './money';

describe('formatVnd', () => {
  it('formats with Vietnamese thousand separators', () => {
    expect(formatVnd(1200000)).toBe('1.200.000đ');
    expect(formatVnd(50000)).toBe('50.000đ');
  });

  it('handles zero and rounds decimals', () => {
    expect(formatVnd(0)).toBe('0đ');
    expect(formatVnd(999.6)).toBe('1.000đ');
  });
});

describe('formatVndShort', () => {
  it('uses k and tr suffixes', () => {
    expect(formatVndShort(250000)).toBe('250k');
    expect(formatVndShort(1200000)).toBe('1,2tr');
    expect(formatVndShort(5000000)).toBe('5tr');
    expect(formatVndShort(500)).toBe('500đ');
  });

  it('switches to tr when thousands would round up to 1000k', () => {
    expect(formatVndShort(999_499)).toBe('999k');
    expect(formatVndShort(999_600)).toBe('1tr');
  });
});

describe('parseVnd', () => {
  it.each([
    ['50k', 50000],
    ['50 K', 50000],
    // Vietnamese thousands grouping before a unit
    ['2.500k', 2500000],
    ['1.200tr', 1200000000],
    ['1,5tr', 1500000],
    ['1.5k', 1500],
    ['2tr', 2000000],
    ['1tr2', 1200000],
    ['1tr25', 1250000],
    ['1.5tr', 1500000],
    ['1,5 triệu', 1500000],
    ['3m', 3000000],
    ['200 nghìn', 200000],
    ['200000', 200000],
    ['1.200.000', 1200000],
    ['1,200,000', 1200000],
    ['200000đ', 200000],
    ['150k vnđ', 150000],
  ])('parses %s', (input, expected) => {
    expect(parseVnd(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.5tr2', '50k2', '12.34', '-5k', 'k'])('rejects %s', (input) => {
    expect(parseVnd(input)).toBeNull();
  });
});

describe('parseVnd safety ceiling (review phase-3 1.1)', () => {
  it('rejects amounts above the 1e12 schema ceiling', () => {
    expect(parseVnd('99999999tr')).toBeNull();
    expect(parseVnd('2000000000000')).toBeNull();
  });
  it('accepts exactly 1e12', () => {
    expect(parseVnd('1000000tr')).toBe(1e12);
  });
  it('rejects numbers losing integer precision', () => {
    expect(parseVnd('12345678901234567890')).toBeNull();
  });
});
