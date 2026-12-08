import {
  Bus,
  Car,
  Hotel,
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

/** Look of a booking row's marker: in/out arrow for a hotel, the vehicle otherwise. */
export type EventIconKey = 'checkin' | 'checkout' | BookingType;

export const EVENT_ICON: Record<EventIconKey, LucideIcon> = {
  checkin: LogIn,
  checkout: LogOut,
  ...BOOKING_TYPE_ICON,
};

export const eventIconKey = (ev: BookingEvent): EventIconKey =>
  ev.kind === 'depart' ? knownType(ev.booking.type) : ev.kind;
