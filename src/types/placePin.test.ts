/** PR #96 review: how a pin was set is saved with the place, and the server schema keeps it. */
import { describe, expect, it } from 'vitest';
import { addActivity, createTrip } from '../store/tripOps';
import { DATA_VERSION, MIN_CLIENT_DATA_VERSION } from './dataVersion';
import { tripSchema } from './tripSchema';

function tripWith(place: object) {
  const t = createTrip({ name: 'Đà Lạt', startDate: '2027-01-15', endDate: '2027-01-15' });
  return addActivity(t, t.days[0]!.id, {
    title: 'Ăn trưa',
    category: 'food',
    status: 'planned',
    place,
  } as never);
}

describe('Place.pin release rule', () => {
  it('raises the data version, so an older build that would drop pin must update first', () => {
    expect(DATA_VERSION).toBeGreaterThanOrEqual(3);
    expect(MIN_CLIENT_DATA_VERSION).toBe(DATA_VERSION);
  });
});

describe('Place.pin in tripSchema', () => {
  it.each(['click', 'moved'])('keeps pin "%s"', (pin) => {
    const parsed = tripSchema.parse(tripWith({ name: 'A', lat: 11.9, lng: 108.4, pin }));
    expect(parsed.days[0]!.activities[0]!.place).toMatchObject({ pin });
  });

  it('a place without pin is still valid; an unknown value is refused', () => {
    expect(tripSchema.safeParse(tripWith({ name: 'A', lat: 11.9, lng: 108.4 })).success).toBe(true);
    expect(
      tripSchema.safeParse(tripWith({ name: 'A', lat: 11.9, lng: 108.4, pin: 'drag' })).success,
    ).toBe(false);
  });
});
