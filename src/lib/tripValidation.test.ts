import { describe, expect, it } from 'vitest';
import { MAX_TRIP_DAYS, validateTripInput } from './tripValidation';
import { addDays } from './dates';

const ok = { name: 'Đà Lạt', startDate: '2026-12-18', endDate: '2026-12-20' };

describe('validateTripInput', () => {
  it('accepts a valid trip, including a one-day trip', () => {
    expect(validateTripInput(ok)).toBeNull();
    expect(validateTripInput({ ...ok, endDate: ok.startDate })).toBeNull();
  });

  it('requires a non-blank name', () => {
    expect(validateTripInput({ ...ok, name: '   ' })).toMatch(/tên/i);
  });

  it('requires both dates', () => {
    expect(validateTripInput({ ...ok, startDate: '' })).toMatch(/ngày/i);
    expect(validateTripInput({ ...ok, endDate: '2026-02-30' })).toMatch(/ngày/i);
  });

  it('rejects an end date before the start date', () => {
    expect(validateTripInput({ ...ok, endDate: '2026-12-17' })).toMatch(/sau ngày bắt đầu/);
  });

  it('limits the trip length', () => {
    const endDate = addDays(ok.startDate, MAX_TRIP_DAYS - 1);
    expect(validateTripInput({ ...ok, endDate })).toBeNull();
    expect(validateTripInput({ ...ok, endDate: addDays(endDate, 1) })).toMatch(/tối đa/);
  });
});
