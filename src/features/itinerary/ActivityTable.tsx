import { ChevronRight, Link2, MapPin, Navigation, Pencil, Trash2 } from 'lucide-react';
import { CARD_CLS } from '../../components/ui';
import { formatTimeRange } from '../../lib/dates';
import { directionsUrl } from '../../lib/maps';
import { formatVnd } from '../../lib/money';
import { safeHttpUrl } from '../../lib/url';
import type { Activity } from '../../types/trip';
import { CategoryChip, NumberBadge } from './ActivityCard';
import { BookingMark } from '../bookings/BookingEventCard';
import {
  bookingEventAria,
  bookingEventCost,
  bookingEventLabel,
  bookingSelectId,
  mergeTimeline,
  type BookingEvent,
} from '../bookings/bookingTimeline';

type Props = {
  activities: Activity[];
  /** The day's booking rows — placed by time between the activities, read-only. */
  events?: BookingEvent[];
  onOpenBooking?: (bookingId: string) => void;
  /** 0-based day index — the order dots take the day's colour (decision 1b). */
  dayIndex: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onEdit: (activity: Activity) => void;
  onDelete?: (activity: Activity) => void;
};

const th = 'px-2 py-2 xl:px-3 text-left font-medium whitespace-nowrap text-slate-500';
const iconBtn = 'inline-flex h-8 w-8 items-center justify-center rounded-chip text-slate-500';

/**
 * Desktop itinerary table (T1, spec §5.2), fixed column widths so a long note never
 * squeezes "Hoạt động" to a sliver. Issue #40: it used to need 9 columns and a 56 rem
 * minimum, so at 1024 px it scrolled sideways. Now 6 columns fit the box at every desktop
 * width (≥ 1024 px): place and note ride under the title as secondary lines (the note
 * clamped to 2 lines, full text in its tooltip and in "Sửa"), and directions / link /
 * edit / delete share one actions column — every value and action is still there.
 */
export function ActivityTable({
  activities,
  events = [],
  onOpenBooking,
  dayIndex,
  selectedId,
  onSelect,
  onEdit,
  onDelete,
}: Props) {
  return (
    <div className={CARD_CLS}>
      <table className="w-full table-fixed text-sm" data-testid="activity-table">
        <colgroup>
          <col className="w-9" />
          <col className="w-[5.75rem]" />
          <col />
          <col className="w-24" />
          <col className="w-24" />
          <col className="w-36" />
        </colgroup>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            <th className={th}>#</th>
            <th className={th}>Giờ</th>
            <th className={th}>Hoạt động</th>
            <th className={th}>Loại</th>
            <th className={`${th} text-right`}>Chi phí</th>
            <th className={th}>
              <span className="sr-only">Thao tác</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {mergeTimeline(activities, events).map((item, pos, all) => {
            if (item.kind === 'booking') {
              const ev = item.event;
              const sel = bookingSelectId(ev.booking.id);
              // Map marker → table: the booking's first row of the day carries the row id
              // TripPage scrolls to, and shows the selection like an activity row does.
              const anchor =
                all.findIndex(
                  (x) => x.kind === 'booking' && x.event.booking.id === ev.booking.id,
                ) === pos;
              // Same fixed, read-only row as on the cards timeline: square marker instead
              // of a number, no edit/delete icons — the whole title opens the booking.
              return (
                <tr
                  key={ev.key}
                  id={anchor ? `row-${sel}` : undefined}
                  data-booking-row=""
                  className={`border-b border-slate-100 align-top last:border-0 ${
                    selectedId === sel ? 'bg-brand-50' : 'bg-accent-50'
                  }`}
                >
                  <td className="px-2 py-2 xl:px-3">
                    <BookingMark event={ev} small />
                  </td>
                  <td className="px-2 py-2.5 font-semibold whitespace-nowrap text-accent-800 tabular-nums xl:px-3">
                    {ev.time || 'Trong ngày'}
                  </td>
                  <td colSpan={2} className="px-2 py-1.5 xl:px-3">
                    <button
                      type="button"
                      onClick={() => onOpenBooking?.(ev.booking.id)}
                      aria-label={bookingEventAria(ev)}
                      className="-mx-1 flex min-h-9 w-full items-center gap-2 rounded px-1 text-left outline-none hover:bg-accent-100 focus-visible:ring-2 focus-visible:ring-brand-700"
                    >
                      <span className="shrink-0 text-caption font-semibold tracking-wide text-accent-800 uppercase">
                        {bookingEventLabel(ev)}
                      </span>
                      <span className="min-w-0 flex-1 font-medium break-words">
                        {ev.booking.title}
                        {ev.booking.code && (
                          <span className="ml-2 text-xs font-normal text-slate-600">
                            Mã {ev.booking.code}
                          </span>
                        )}
                      </span>
                      <ChevronRight
                        size={16}
                        className="shrink-0 text-accent-700"
                        aria-hidden="true"
                      />
                    </button>
                  </td>
                  {/* Chi phí column, like the activity rows (Trả phòng shows none: one stay,
                      one price). */}
                  <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums xl:px-3">
                    {bookingEventCost(ev) ? formatVnd(bookingEventCost(ev)!) : '–'}
                  </td>
                  <td />
                </tr>
              );
            }
            const a = item.activity;
            const i = item.index;
            const skipped = a.status === 'skipped';
            const link = safeHttpUrl(a.link);
            return (
              <tr
                key={a.id}
                id={`row-${a.id}`}
                onClick={() => onSelect(a.id)}
                className={`cursor-pointer border-b border-slate-100 align-top last:border-0 hover:bg-brand-50/50 ${
                  a.id === selectedId ? 'bg-brand-50' : ''
                } ${skipped ? 'text-slate-500' : ''}`}
              >
                <td className="px-2 py-2 xl:px-3">
                  <NumberBadge activity={a} index={i} dayIndex={dayIndex} small />
                </td>
                <td className="px-2 py-2.5 whitespace-nowrap tabular-nums xl:px-3">
                  {formatTimeRange(a.startTime, a.endTime)}
                </td>
                <td className="min-w-0 px-2 py-2 xl:px-3">
                  {/* The row is clickable for the mouse; this button is the same action for
                      the keyboard and screen readers (Tab, Enter/Space, "pressed" = selected). */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(a.id);
                    }}
                    aria-pressed={a.id === selectedId}
                    // Only a placed activity has a marker to show (code review PR #46).
                    title={a.place ? 'Xem trên bản đồ' : undefined}
                    className={`-mx-1 block max-w-full rounded px-1 text-left font-medium break-words outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${
                      skipped ? 'line-through' : ''
                    }`}
                  >
                    {a.title}
                  </button>
                  {a.place && (
                    <p className="mt-0.5 flex items-start gap-1 text-xs break-words text-slate-600">
                      <MapPin size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0">{a.place.name}</span>
                    </p>
                  )}
                  {a.note && (
                    <p
                      className="mt-0.5 line-clamp-2 text-xs break-words whitespace-pre-line text-slate-500"
                      title={a.note}
                    >
                      {a.note}
                    </p>
                  )}
                </td>
                <td className="px-2 py-2 xl:px-3">
                  <CategoryChip category={a.category} />
                </td>
                <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums xl:px-3">
                  {a.plannedCost ? formatVnd(a.plannedCost) : '–'}
                </td>
                <td className="px-1 py-1.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end">
                    {a.place && (
                      <a
                        href={directionsUrl(a.place)}
                        target="_blank"
                        rel="noopener"
                        className={`${iconBtn} text-brand-700 hover:bg-brand-50`}
                        title="Chỉ đường (Google Maps)"
                        aria-label={`Chỉ đường tới ${a.title}`}
                      >
                        <Navigation size={15} aria-hidden="true" />
                      </a>
                    )}
                    {link && (
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener"
                        className={`${iconBtn} hover:bg-slate-100`}
                        title="Mở link của hoạt động"
                        aria-label={`Link của ${a.title}`}
                      >
                        <Link2 size={15} aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(a)}
                      className={`${iconBtn} hover:bg-slate-100`}
                      title="Sửa"
                      aria-label={`Sửa ${a.title}`}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(a)}
                        data-delete-for={a.id}
                        className={`${iconBtn} hover:bg-red-50 hover:text-red-700`}
                        title="Xóa hoạt động"
                        aria-label={`Xóa ${a.title}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
          {activities.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                {events.length > 0
                  ? 'Chưa có hoạt động trong ngày này.'
                  : 'Chưa có hoạt động nào trong ngày này.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
