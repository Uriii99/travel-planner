// @vitest-environment jsdom
/**
 * Issue #107: on a phone the booking form's date field showed "20/12/202" — the weekday
 * sat beside the field and took the room the date text needs (a Sunday's "Chủ nhật" most
 * of all). The weekday now sits at the right of the field's label. All data invented.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTrip } from '../../store/tripOps';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking } from '../../types/trip';
import { BookingForm } from './BookingForm';

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
});
afterEach(cleanup);

const trip = createTrip({ name: 'Đà Nẵng', startDate: '2026-12-13', endDate: '2026-12-20' });
const flight: Booking = {
  id: 'b1',
  type: 'flight',
  title: 'VN245 HN–Đà Nẵng',
  start: '2026-12-13T18:30', // Chủ nhật
  end: '2026-12-20T20:00', // Chủ nhật
};

it('shows each weekday in the label row, not beside the date field', () => {
  render(<BookingForm trip={trip} initial={flight} onSave={vi.fn()} onClose={vi.fn()} />);
  const sundays = screen.getAllByText('Chủ nhật');
  expect(sundays).toHaveLength(2);
  for (const [i, id] of ['bk-start', 'bk-end'].entries()) {
    const field = document.getElementById(id)!;
    // The weekday no longer shares the date field's row…
    expect(field.closest('.flex.gap-2')!.textContent).not.toContain('Chủ nhật');
    // …it shares the label's row above it.
    expect(sundays[i]!.parentElement!.textContent).toMatch(i ? /^Đến nơi/ : /^Khởi hành/);
  }
});

it('shows no weekday while a date is missing', () => {
  render(
    <BookingForm
      trip={trip}
      initial={{ ...flight, end: undefined }}
      onSave={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getAllByText('Chủ nhật')).toHaveLength(1);
});
