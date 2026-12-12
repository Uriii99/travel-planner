// @vitest-environment jsdom
/**
 * Issue #94 (TC-005): the "Xuất lịch trình (Excel)" button sits in the trip header next to
 * "Nhập lịch trình", has an accessible name and tooltip, downloads the whole trip at once
 * and says what it exported.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as download from '../../lib/download';
import { useAuth } from '../../store/auth';
import { useSync } from '../../store/sync';
import { useToast } from '../../store/toast';
import { addActivity, createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubScrollIntoView } from '../../test/jsdom';
import { TripPage } from './TripPage';
import { XLSX_MIME } from '../../lib/itineraryXlsx';

vi.mock('../../lib/download', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/download')>()),
  downloadFile: vi.fn(),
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
  vi.mocked(download.downloadFile).mockClear();
});
afterEach(() => cleanup());

describe('trip header export button (issue #94)', () => {
  it('TC-005: next to "Nhập lịch trình", with an accessible name and tooltip', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const exp = screen.getByRole('button', { name: 'Xuất lịch trình (Excel)' });
    expect(exp.getAttribute('title')).toBe('Xuất lịch trình (Excel)');
    const imp = screen.getByRole('button', { name: 'Nhập lịch trình' });
    expect(imp.nextElementSibling).toBe(exp);
  });

  it('TC-005: a press downloads the whole trip as Excel and says what it exported', async () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xuất lịch trình (Excel)' }));
    await waitFor(() => expect(download.downloadFile).toHaveBeenCalled());
    const [file, bytes, mime] = vi.mocked(download.downloadFile).mock.calls[0]!;
    expect(file).toBe('da-lat-lich-trinh.xlsx');
    expect(mime).toBe(XLSX_MIME);
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]); // a zip (.xlsx)
    await waitFor(() => expect(useToast.getState().toast?.message).toBeTruthy());
    expect(useToast.getState().toast?.message).toBe(
      'Đã xuất lịch trình: da-lat-lich-trinh.xlsx — 2 ngày, 2 dòng',
    );
  });

  it('a failed export says so, and the button is ready again (PR #96 review)', async () => {
    vi.mocked(download.downloadFile).mockImplementationOnce(() => {
      throw new Error('boom');
    });
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const exp = screen.getByRole('button', { name: 'Xuất lịch trình (Excel)' });
    fireEvent.click(exp);
    await waitFor(() =>
      expect(useToast.getState().toast?.message).toBe('Không xuất được lịch trình — thử lại'),
    );
    await waitFor(() => expect((exp as HTMLButtonElement).disabled).toBe(false));
  });
});
