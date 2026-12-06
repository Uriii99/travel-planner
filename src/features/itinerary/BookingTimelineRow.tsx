import { BookingEventCard, BookingMark } from '../bookings/BookingEventCard';
import type { BookingEvent } from '../bookings/bookingTimeline';

/**
 * A booking on the day's timeline rail (mockup booking-timeline.html, frame 1): same
 * time column and rail segments as ActivityCard, so the line runs through it unbroken,
 * but a square booking marker instead of the numbered dot and no grip — it stands fixed
 * by its time (decision 4). Not a sortable item: dnd-kit never sees it.
 */
export function BookingTimelineRow({
  event,
  first,
  last,
  anchorId,
  selected,
  onOpen,
}: {
  event: BookingEvent;
  first: boolean;
  last: boolean;
  /** `card-…` id for the map → list scroll, on the booking's first row of the day. */
  anchorId?: string;
  selected?: boolean;
  onOpen: () => void;
}) {
  return (
    <div id={anchorId} data-booking-row="" className="flex gap-2.5">
      <div className="w-11 shrink-0 pt-3 text-right tabular-nums">
        {event.time ? (
          <div className="text-small font-bold text-accent-800">{event.time}</div>
        ) : (
          <div className="text-caption text-slate-500">Trong ngày</div>
        )}
      </div>
      <div className="flex w-7 shrink-0 flex-col items-center">
        <div aria-hidden="true" className={`h-3 w-0.5 ${first ? '' : 'bg-brand-200'}`} />
        <BookingMark event={event} />
        {!last && (
          <div aria-hidden="true" data-rail="" className="-mb-2.5 w-0.5 flex-1 bg-brand-200" />
        )}
      </div>
      <BookingEventCard event={event} onOpen={onOpen} selected={selected} />
    </div>
  );
}
