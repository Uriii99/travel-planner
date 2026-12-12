// @vitest-environment jsdom
/**
 * GĐ 6 UI-1: toast + undo, sync status panel, offline strip, trips grouped by phase with
 * a ⋯ menu, the "Sổ Tay Chuyến Đi" login screen and the install hint.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../features/auth/LoginPage';
import { TripsPage } from '../features/trips/TripsPage';
import { addDays, todayInVietnam } from '../lib/dates';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { dismissToast, showToast, TOAST_MS, useToast } from '../store/toast';
import { createTrip } from '../store/tripOps';
import { useTrips } from '../store/trips';
import { stubDialog, stubMatchMedia } from '../test/jsdom';
import { InstallHint } from './InstallHint';
import { OfflineBar, SyncStatus } from './SyncStatus';
import { Toaster } from './Toaster';

afterEach(() => {
  cleanup();
  dismissToast();
  vi.useRealTimers();
  localStorage.clear();
});

describe('toast', () => {
  it('shows one message, runs undo once and hides itself', () => {
    vi.useFakeTimers();
    const undo = vi.fn();
    render(<Toaster />);
    act(() => showToast('Đã đánh dấu đã đi', undo));
    expect(screen.getByRole('status').textContent).toContain('Đã đánh dấu đã đi');
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).toBeNull();

    act(() => showToast('Đã lưu'));
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
    act(() => vi.advanceTimersByTime(TOAST_MS + 10));
    expect(useToast.getState().toast).toBeNull();
  });

  it('a newer toast replaces the older one', () => {
    showToast('một');
    showToast('hai');
    expect(useToast.getState().toast?.message).toBe('hai');
  });
});

describe('sync status in the header', () => {
  beforeEach(() =>
    useSync.setState({
      indicator: 'syncing',
      online: true,
      lastSyncedAt: undefined,
      meta: {
        a: { syncedVersion: 1, dirty: true },
        b: { syncedVersion: 1, dirty: false },
      } as never,
    }),
  );

  it('pill → panel with pending count and "Đồng bộ ngay"', () => {
    render(<SyncStatus />);
    fireEvent.click(screen.getByRole('button', { name: /Trạng thái đồng bộ/ }));
    const panel = screen.getByRole('dialog', { name: 'Đồng bộ' });
    expect(within(panel).getByText('Kế hoạch có thay đổi chờ gửi').nextSibling?.textContent).toBe(
      '1',
    );
    expect(within(panel).getByText('chưa có trong lần mở này')).toBeDefined();
    expect(
      within(panel).getByRole<HTMLButtonElement>('button', { name: /Đồng bộ ngay/ }).disabled,
    ).toBe(false);
  });

  it('offline: the button says why it is off, and the strip shows until closed', () => {
    useSync.setState({ online: false, indicator: 'offline' });
    render(
      <>
        <SyncStatus />
        <OfflineBar />
      </>,
    );
    expect(screen.getByText(/Đang offline/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Trạng thái đồng bộ/ }));
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Cần mạng để đồng bộ' }).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn thông báo offline' }));
    expect(screen.queryByText(/Đang offline/)).toBeNull();
  });
});

describe('trips list grouped by phase', () => {
  const today = todayInVietnam();
  const make = (name: string, from: number, to: number) =>
    createTrip({ name, startDate: addDays(today, from), endDate: addDays(today, to) });

  beforeEach(() => {
    useAuth.setState({ user: { id: 'u1', username: 'an' } } as never);
    useTrips.setState({
      trips: [make('Đà Lạt', -1, 1), make('Phú Yên', 10, 12), make('Huế', -30, -28)],
    });
  });

  it('ongoing card first with day N/M and "Xem lịch hôm nay" (#12); past collapsed', () => {
    render(<TripsPage />);
    const ongoing = screen.getByRole('region', { name: 'Đang đi' });
    expect(within(ongoing).getByText('Đà Lạt')).toBeDefined();
    expect(within(ongoing).getByText(/Ngày 2\/3/)).toBeDefined();
    // F7 (UI-4): the whole card is ONE link named "trip — ngày N trên M"; "Xem lịch hôm
    // nay" is only a span inside it, never a second interactive element.
    const cardLink = within(ongoing).getByRole('link', { name: 'Đà Lạt — ngày 2 trên 3' });
    expect(within(cardLink).getByText(/Xem lịch hôm nay/).tagName).toBe('SPAN');
    const upcoming = screen.getByRole('region', { name: 'Sắp tới' });
    expect(within(upcoming).getByText('còn 10 ngày')).toBeDefined();
    expect(screen.queryByText('Huế')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Đã qua \(1\)/ }));
    expect(screen.getByText('Huế')).toBeDefined();
  });

  it('secondary actions are in the ⋯ menu; duplicating offers undo', () => {
    stubDialog();
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Thao tác với “Phú Yên”' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nhân bản' }));
    expect(useTrips.getState().trips).toHaveLength(4);
    const t = useToast.getState().toast!;
    expect(t.message).toContain('Phú Yên');
    t.undo!();
    expect(useTrips.getState().trips).toHaveLength(3);
  });

  it('empty: two ways in — create or import', () => {
    useTrips.setState({ trips: [] });
    render(<TripsPage />);
    expect(screen.getByText('Chưa có kế hoạch nào')).toBeDefined();
    expect(screen.getByRole('button', { name: /Tạo kế hoạch/ })).toBeDefined();
    expect(screen.getByRole('button', { name: /Nhập từ Google Sheet/ })).toBeDefined();
  });
});

describe('login — Sổ Tay Chuyến Đi', () => {
  // Phone layout (issue #16): photo full-screen behind the card.
  beforeEach(() => stubMatchMedia(false));

  it('brand, pure-CSS scene (no image file), tabs and the switch link', () => {
    render(<LoginPage />);
    expect(screen.getByRole('heading', { name: 'Sổ Tay Chuyến Đi' })).toBeDefined();
    // The desk scene is 100% CSS — decorative, aria-hidden, and not a single <img>.
    const scene = document.querySelector('.login-scene')!;
    expect(scene.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('.login-veil')).toBeTruthy();
    expect(document.querySelector('img:not([data-brand-mark])')).toBeNull();
    expect(screen.queryByText(/Ảnh:|Pexels|Hà Giang/)).toBeNull();
    expect(screen.getByLabelText('Tên đăng nhập').getAttribute('autocomplete')).toBe('username');
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký ngay' }));
    expect(screen.getByRole('tab', { name: 'Tạo tài khoản' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByLabelText('Mã mời')).toBeDefined();
  });
});

describe('install hint', () => {
  it('install button appears even when beforeinstallprompt fired before mount', async () => {
    // Regression (review UI-1): the event fires once per load, often before React mounts.
    // It must be captured at module scope, not in an effect.
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Android Chrome');
    const evt = new Event('beforeinstallprompt');
    Object.assign(evt, { prompt: () => Promise.resolve() });
    window.dispatchEvent(evt); // BEFORE any render — the old effect-listener would miss this
    render(<InstallHint />); // first visit — still hidden
    cleanup();
    render(<InstallHint />); // second visit
    const install = screen.getByRole('button', { name: 'Cài đặt' });
    expect(install).toBeDefined();
    // Consume the prompt so the module-level capture does not leak into other tests.
    fireEvent.click(install);
    await act(() => Promise.resolve());
    expect(screen.queryByRole('button', { name: 'Cài đặt' })).toBeNull();
    vi.restoreAllMocks();
  });

  it('hidden on the first visit, shown on the second on iOS, closable for good', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone Safari');
    const first = render(<InstallHint />);
    expect(screen.queryByText(/màn hình chính/)).toBeNull();
    first.unmount();
    render(<InstallHint />);
    expect(screen.getByText('Thêm Sổ Tay vào màn hình chính')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Không nhắc nữa' }));
    cleanup();
    render(<InstallHint />);
    expect(screen.queryByText(/màn hình chính/)).toBeNull();
    vi.restoreAllMocks();
  });
});
