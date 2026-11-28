import { describe, expect, it } from 'vitest';
import { formatVnd } from './money';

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
