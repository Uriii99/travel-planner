import {
  Bus,
  Car,
  createLucideIcon,
  Hotel,
  KeyRound,
  LogIn,
  Plane,
  Ticket,
  TrainFront,
  type LucideIcon,
} from 'lucide-react';
import type { BookingType } from '../../types/trip';
import type { BookingEvent } from './bookingTimeline';
import { knownType } from './bookingTypes';

export const BOOKING_TYPE_ICON: Record<BookingType, LucideIcon> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  hotel: Hotel,
  rental: Car,
  other: Ticket,
};

/**
 * Look of a booking row's marker: in/out arrow for a hotel, key / car for a rental, the
 * vehicle otherwise. A rental pickup must not share the hotel check-in arrow.
 */
export type EventIconKey = 'checkin' | 'checkout' | 'rentalPickup' | 'rentalReturn' | BookingType;

// Lucide's log-out mirrored left-right: the arrow leaves the door toward the left, opposite
// to the check-in arrow that enters from the left.
const CheckOut = createLucideIcon('check-out', [
  ['path', { d: 'm8 17-5-5 5-5', key: 'a' }],
  ['path', { d: 'M3 12h12', key: 'b' }],
  ['path', { d: 'M15 21h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4', key: 'c' }],
]);

export const EVENT_ICON: Record<EventIconKey, LucideIcon> = {
  checkin: LogIn,
  checkout: CheckOut,
  rentalPickup: KeyRound,
  rentalReturn: Car,
  ...BOOKING_TYPE_ICON,
};

export const eventIconKey = (ev: BookingEvent): EventIconKey => {
  if (ev.kind === 'depart') return knownType(ev.booking.type);
  if (ev.booking.type === 'rental') return ev.kind === 'checkin' ? 'rentalPickup' : 'rentalReturn';
  return ev.kind;
};
