import { ChevronDown, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import { bookingDates, isOutsideTrip } from '../../lib/tripRange';
import { bookingEventsOn } from '../bookings/bookingTimeline';
import { BookingTimelineRow } from './BookingTimelineRow';
import type { Trip } from '../../types/trip';

/**
 * Issue #61: bookings dated outside the trip range never reach a day's timeline (the day
 * view matches exact trip dates). Instead of vanishing, they are listed at the end of the
 * itinerary in a collapsed section, as the same timeline rows, grouped by their date. Tap
 * a row to edit its date. Renders nothing when every booking sits inside the plan.
 */
export function OutsidePlanSection({
  trip,
  onOpenBooking,
}: {
  trip: Trip;
  onOpenBooking: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => {
    const dates = [...new Set(trip.bookings.flatMap(bookingDates))]
      .filter((d) => isOutsideTrip(trip, d))
      .sort();
    return dates.map((date) => ({ date, events: bookingEventsOn(trip.bookings, date) }));
  }, [trip]);
  // Bookings, not timeline marks: a hotel outside on both ends is one booking — the same
  // count as the "Ngoài kế hoạch" chips in Đặt chỗ (PR #60 review).
  const total = new Set(groups.flatMap((g) => g.events.map((ev) => ev.booking.id))).size;
  if (total === 0) return null;

  return (
    <section
      aria-label="Ngoài kế hoạch"
      className="mt-4 rounded-card border border-amber-200 bg-white p-3"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        // only while the body exists (rendered when open) — like SpeedDial / ActivityCard
        aria-controls={open ? 'outside-plan-body' : undefined}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-btn px-1 text-left text-sm font-semibold text-amber-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
      >
        <span className="flex items-center gap-1.5">
          <TriangleAlert size={16} aria-hidden="true" />
          Ngoài kế hoạch ({total})
        </span>
        <ChevronDown size={18} aria-hidden="true" className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <div id="outside-plan-body" className="mt-2 space-y-3">
          <p className="text-xs text-slate-600">
            Các mốc này nằm ngoài ngày của chuyến nên không hiện trong lịch trình từng ngày. Bấm vào
            một mốc để sửa ngày.
          </p>
          {groups.map(({ date, events }) => (
            <div key={date}>
              <p className="mb-1 text-xs font-semibold text-slate-500">
                {weekdayVi(date)}, {formatDayMonth(date)}
              </p>
              {events.map((ev, i) => (
                <BookingTimelineRow
                  key={ev.key}
                  event={ev}
                  first={i === 0}
                  last={i === events.length - 1}
                  onOpen={() => onOpenBooking(ev.booking.id)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
