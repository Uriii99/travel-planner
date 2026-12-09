import { describe, expect, it } from 'vitest';
import { knownCategory } from './categories';

describe('#74 · a category from a newer build draws as "Khác"', () => {
  it('known categories pass through, an unknown one falls back to other', () => {
    expect(knownCategory('food')).toBe('food');
    expect(knownCategory('stay')).toBe('stay');
    expect(knownCategory('rental_car')).toBe('other');
    expect(knownCategory('toString')).toBe('other');
  });
});
