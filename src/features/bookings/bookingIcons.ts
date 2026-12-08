import {
  Bus,
  Car,
  Hotel,
  KeyRound,
  LogIn,
  LogOut,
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

export const EVENT_ICON: Record<EventIconKey, LucideIcon> = {
  checkin: LogIn,
  checkout: LogOut,
  rentalPickup: KeyRound,
  rentalReturn: Car,
  ...BOOKING_TYPE_ICON,
};

export const eventIconKey = (ev: BookingEvent): EventIconKey => {
  if (ev.kind === 'depart') return knownType(ev.booking.type);
  if (ev.booking.type === 'rental') return ev.kind === 'checkin' ? 'rentalPickup' : 'rentalReturn';
  return ev.kind;
};
