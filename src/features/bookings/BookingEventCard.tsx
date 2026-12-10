import { ChevronRight, MapPin } from 'lucide-react';
import { BOOKING_TYPE_ICON, EVENT_ICON, eventIconKey } from './bookingIcons';
import { formatVndShort } from '../../lib/money';
import {
  bookingEventAria,
  bookingEventCost,
  bookingEventLabel,
  type BookingEvent,
} from './bookingTimeline';
import { knownType } from './bookingTypes';

/**
 * Booking marker: a ROUNDED SQUARE with the type icon — activities are numbered CIRCLES
 * in the day colour. Shape + icon, never colour alone (ui-ux-pro-max: color-not-only).
 */
export function BookingMark({ event, small }: { event: BookingEvent; small?: boolean }) {
  const Icon = EVENT_ICON[eventIconKey(event)];
  return (
    <span
      aria-hidden="true"
      data-booking-mark=""
      className={`inline-flex shrink-0 items-center justify-center rounded-md border border-accent-300 bg-accent-100 text-accent-800 ${
        small ? 'h-6 w-6' : 'h-7 w-7'
      }`}
    >
      <Icon size={small ? 13 : 15} />
    </span>
  );
}

/**
 * The booking row itself: one button (≥ 56 px) that opens the booking's edit form. No
 * tick (decision 1), no drag handle (decision 4), no order number — it is not a step the
 * traveller completes, it is a fixed point of the day. A text label names the type
 * (MÁY BAY / NHẬN PHÒNG …) and the chevron says it opens something.
 */
export function BookingEventCard({
  event,
  onOpen,
  selected,
  past,
  withMark,
  showTime,
}: {
  event: BookingEvent;
  onOpen: () => void;
  selected?: boolean;
  /** Already behind us today: a "Đã qua" tag — not an opacity fade (contrast). */
  past?: boolean;
  /** Marker inside the card (Hôm nay has no rail to carry it). */
  withMark?: boolean;
  /** Time inside the card (Hôm nay has no time column). */
  showTime?: boolean;
}) {
  const b = event.booking;
  const TypeIcon = BOOKING_TYPE_ICON[knownType(b.type)];
  const cost = bookingEventCost(event);
  const other =
    event.kind === 'checkin' && b.end
      ? `đến ${b.end.slice(8, 10)}/${b.end.slice(5, 7)}`
      : event.kind === 'checkout'
        ? `nhận ${b.start.slice(8, 10)}/${b.start.slice(5, 7)}`
        : '';
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={bookingEventAria(event)}
      data-booking-event={event.key}
      className={`flex min-h-14 w-full min-w-0 flex-1 items-center gap-2.5 rounded-card border p-3 text-left transition-colors outline-none hover:bg-accent-100 focus-visible:ring-2 focus-visible:ring-brand-700 ${
        selected ? 'border-brand-700 bg-accent-50 ring-2 ring-brand-300' : 'border-accent-200'
      } ${past ? 'bg-white' : 'bg-accent-50'}`}
    >
      {withMark && <BookingMark event={event} />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="inline-flex items-center gap-1 text-caption font-semibold tracking-wide text-accent-800 uppercase">
            <TypeIcon size={12} aria-hidden="true" />
            {bookingEventLabel(event)}
          </span>
          {past && (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-caption text-slate-600">
              Đã qua
            </span>
          )}
          {/* Same spot and style as the planned cost on an activity card. */}
          {cost ? (
            <span className="ml-auto text-sm font-medium whitespace-nowrap text-slate-700 tabular-nums">
              {formatVndShort(cost)}
            </span>
          ) : null}
        </div>
        <div className="font-medium break-words">{b.title}</div>
        <div className="flex flex-wrap items-center gap-x-2 text-sm text-slate-600">
          {showTime && (
            <span className="font-semibold text-accent-800 tabular-nums">
              {event.time || 'Trong ngày'}
            </span>
          )}
          {other && <span>{other}</span>}
          {b.code && <span>Mã {b.code}</span>}
          {b.place && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin size={13} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{b.place.name}</span>
            </span>
          )}
        </div>
      </div>
      <ChevronRight size={18} className="shrink-0 text-accent-700" aria-hidden="true" />
    </button>
  );
}
