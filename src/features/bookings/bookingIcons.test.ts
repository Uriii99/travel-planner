import { Car, KeyRound, LogIn, LogOut } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { Booking, BookingType } from '../../types/trip';
import { EVENT_ICON, eventIconKey } from './bookingIcons';
import type { BookingEvent, BookingEventKind } from './bookingTimeline';

const ev = (type: BookingType, kind: BookingEventKind): BookingEvent => ({
  key: `${type}-${kind}`,
  booking: { id: type, type, title: type, start: '2026-12-20T08:00' } as Booking,
  kind,
  time: '08:00',
});

describe('booking timeline markers', () => {
  it('a car pickup does not reuse the hotel check-in arrow', () => {
    const icon = EVENT_ICON[eventIconKey(ev('rental', 'checkin'))];
    expect(icon).toBe(KeyRound);
    expect(icon).not.toBe(LogIn);
  });

  it('a car return uses the car, not the hotel check-out arrow', () => {
    expect(EVENT_ICON[eventIconKey(ev('rental', 'checkout'))]).toBe(Car);
  });

  it('hotel check-in and check-out point in opposite directions', () => {
    expect(EVENT_ICON[eventIconKey(ev('hotel', 'checkin'))]).toBe(LogIn);
    expect(EVENT_ICON[eventIconKey(ev('hotel', 'checkout'))]).not.toBe(LogIn);
    expect(EVENT_ICON[eventIconKey(ev('hotel', 'checkout'))]).not.toBe(LogOut);
  });
});
