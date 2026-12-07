import { TriangleAlert } from 'lucide-react';
import { formatDateRange } from '../lib/dates';
import { isOutsideTrip } from '../lib/tripRange';
import { isValidDate } from '../types/tripSchema';
import type { Trip } from '../types/trip';

/**
 * Soft warning under a date field picked outside the trip range (issue #61). Amber, with
 * an icon and words — never colour alone — and never blocks saving: pre-trip purchases
 * and late returns are legitimate. Derived from the committed value, so it updates on
 * blur/pick, not on every keystroke. The role="status" box is always there (empty when
 * inside the range): screen readers announce changes INSIDE an existing live region, often
 * not one that appears already filled (PR #60 review).
 */
export function OutsideRangeNote({
  trip,
  date,
}: {
  trip: Pick<Trip, 'startDate' | 'endDate'>;
  date: string;
}) {
  const outside = isValidDate(date) && isOutsideTrip(trip, date);
  return (
    <div role="status">
      {outside && (
        <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-amber-800">
          <TriangleAlert size={14} className="mt-px shrink-0" aria-hidden="true" />
          <span>
            Ngoài khoảng kế hoạch ({formatDateRange(trip.startDate, trip.endDate)}) — vẫn lưu được.
          </span>
        </p>
      )}
    </div>
  );
}
