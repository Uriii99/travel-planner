// @vitest-environment jsdom
/**
 * Issue #94 (TC-005): the "Xuất lịch trình (CSV)" button sits in the trip header next to
 * "Nhập lịch trình", has an accessible name and tooltip, downloads the whole trip at once
 * and says what it exported.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as download from '../../lib/download';
import { useAuth } from '../../store/auth';
import { useSync } from '../../store/sync';
import { useToast } from '../../store/toast';
import { addActivity, createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubScrollIntoView } from '../../test/jsdom';
import { TripPage } from './TripPage';

vi.mock('../../lib/download', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/download')>()),
  downloadText: vi.fn(),
}));

function seed() {
  let trip = createTrip({ name: 'Đà Lạt', startDate: '2027-01-15', endDate: '2027-01-16' });
  trip = addActivity(trip, trip.days[0]!.id, {
    title: 'Cà phê Tùng',
    category: 'food',
    status: 'planned',
  } as never);
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  stubScrollIntoView();
  localStorage.clear();
  useSync.setState({ online: true });
  useAuth.setState({
    status: 'authed',
    user: { id: 'u1', username: 'bob' },
    unreachable: false,
    serverError: false,
    expired: false,
  });
  useToast.setState({ toast: null });
  vi.mocked(download.downloadText).mockClear();
});
afterEach(() => cleanup());

describe('trip header export button (issue #94)', () => {
  it('TC-005: next to "Nhập lịch trình", with an accessible name and tooltip', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const exp = screen.getByRole('button', { name: 'Xuất lịch trình (CSV)' });
    expect(exp.getAttribute('title')).toBe('Xuất lịch trình (CSV)');
    const imp = screen.getByRole('button', { name: 'Nhập lịch trình' });
    expect(imp.nextElementSibling).toBe(exp);
  });

  it('TC-005: a press downloads the whole trip as CSV and says what it exported', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xuất lịch trình (CSV)' }));
    const [file, text, mime] = vi.mocked(download.downloadText).mock.calls[0]!;
    expect(file).toBe('da-lat-lich-trinh.csv');
    expect(mime).toBe('text/csv;charset=utf-8');
    expect(text).toContain('Cà phê Tùng');
    expect(useToast.getState().toast?.message).toBe(
      'Đã xuất lịch trình: da-lat-lich-trinh.csv — 2 ngày, 2 dòng',
    );
  });
});
