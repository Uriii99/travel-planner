// @vitest-environment jsdom
/**
 * GĐ 8 UI-2 (phase-8): touch targets ≥ 24 px (F6), the one solid "selected" look for
 * pickers (F14), the three sign-out actions in the app's own ConfirmDialog (F20 — no
 * window.confirm anywhere) and the shared <Segmented> control.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { useToast } from '../store/toast';
import { createTrip } from '../store/tripOps';
import { useTrips } from '../store/trips';
import { stubDialog, stubMatchMedia } from '../test/jsdom';
import { AccountMenu } from './AccountMenu';
import { Segment, Segmented } from './Segmented';
import { btnDanger, btnGhost, btnPrimary, btnSecondary, pickerCls } from './ui';
import { DayHeader } from '../features/itinerary/DayHeader';
import { TripPage } from '../features/itinerary/TripPage';
import { ExpenseForm } from '../features/expenses/ExpenseForm';
import type { Trip } from '../types/trip';

vi.mock('../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../store/templates')>()),
  loadTemplates: async () => {},
}));

function seed(): Trip {
  const trip = createTrip({ name: 'Quy Nhơn', startDate: '2026-08-08', endDate: '2026-08-10' });
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  localStorage.clear();
  useToast.setState({ toast: null });
  useSync.setState({ online: true });
  useAuth.setState({
    status: 'authed',
    user: { id: 'u1', username: 'bob' },
    unreachable: false,
    serverError: false,
    expired: false,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('F6 · touch targets ≥ 24 px', () => {
  it('the rename-day button carries min-h-6/min-w-6 (24 × 24 px)', () => {
    const trip = seed();
    render(
      <DayHeader
        day={trip.days[0]!}
        index={0}
        view="cards"
        onViewChange={() => {}}
        onRename={() => {}}
        onSortByTime={() => {}}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Đặt tên ngày' });
    expect(btn.className).toContain('min-h-6');
    expect(btn.className).toContain('min-w-6');
  });

  it('every button variant is at least 44 px tall below lg (max-lg:min-h-11)', () => {
    // The guarantee lives in the shared primitives — assert there, not on one instance
    // that could carry its own height class and mask a regression (review UI-2).
    for (const cls of [btnPrimary, btnSecondary, btnGhost, btnDanger]) {
      expect(cls).toContain('max-lg:min-h-11');
    }
  });
});

describe('F14 · one solid "selected" look for pickers', () => {
  it('pickerCls is the solid sea block when active, quiet bordered when idle', () => {
    expect(pickerCls(true)).toContain('bg-brand-600');
    expect(pickerCls(true)).toContain('text-white');
    expect(pickerCls(false)).toContain('border-field');
    expect(pickerCls(false)).not.toContain('bg-brand-600');
  });

  it('expense category and payment method share the exact same active classes', () => {
    const trip = seed();
    render(<ExpenseForm trip={trip} prefill={{}} onClose={() => {}} />);
    // Pick one of each: both must turn into the same solid block (was brand vs slate-700).
    fireEvent.click(screen.getByRole('button', { name: 'Ăn uống' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển khoản' }));
    const cat = screen.getByRole('button', { name: 'Ăn uống' });
    const pay = screen.getByRole('button', { name: 'Chuyển khoản' });
    for (const el of [cat, pay]) {
      expect(el.getAttribute('aria-pressed')).toBe('true');
      expect(el.className).toContain('bg-brand-600');
      expect(el.className).toContain('text-white');
    }
    expect(cat.className).not.toContain('slate-700');
    expect(pay.className).not.toContain('slate-700');
    // The dense payment grid keeps small labels — lost in the first pickerCls pass (review).
    expect(pay.className).toContain('text-sm');
  });
});

describe('F20 · sign-out actions confirm in the app ConfirmDialog', () => {
  const openMenu = () => {
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
  };

  it('plain "Thoát": Hủy does not sign out; confirm signs out WITHOUT the wipe', async () => {
    const logout = vi.spyOn(useAuth.getState(), 'logout').mockResolvedValue(undefined);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Thoát' }));
    // The app's dialog, in the primary (non-destructive) tone — sign-out is not a red button.
    screen.getByRole('dialog', { name: 'Thoát tài khoản' });
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(logout).not.toHaveBeenCalled();

    // Re-open and confirm.
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Thoát' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Thoát' }));
    });
    expect(logout).toHaveBeenCalledTimes(1);
    expect(logout).toHaveBeenCalledWith(); // no `true` — the local data stays
  });

  it('"Thoát và xóa dữ liệu" warns about unsynced trips and wipes on confirm', async () => {
    useSync.setState({
      meta: { t1: { syncedVersion: 0, dirty: true, pendingDelete: false, conflict: false } },
    });
    const logout = vi.spyOn(useAuth.getState(), 'logout').mockResolvedValue(undefined);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Thoát và xóa dữ liệu/ }));
    const dlg = screen.getByRole('dialog', { name: 'Thoát và xóa dữ liệu' });
    expect(dlg.textContent).toMatch(/1 kế hoạch chưa đồng bộ/);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa và thoát' }));
    });
    expect(logout).toHaveBeenCalledWith(true);
  });

  it('cancelling hands focus back to the account button (the menu item is gone)', async () => {
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Thoát' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    // Deferred past the native <dialog> close(): the browser's own focus restoration runs
    // synchronously in close() and would otherwise win over the hand-back.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tài khoản bob' }));
  });

  it('no window.confirm is involved anywhere in the menu', () => {
    const confirm = vi.spyOn(window, 'confirm');
    vi.spyOn(api, 'logoutOthers').mockResolvedValue({ ok: true });
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Thoát trên các thiết bị khác/ }));
    screen.getByRole('dialog', { name: 'Thoát trên các thiết bị khác' });
    expect(confirm).not.toHaveBeenCalled();
  });

  it('the wipe warning is reactive: a trip dirtied while the dialog is open shows up', () => {
    useSync.setState({ meta: {} });
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Thoát và xóa dữ liệu/ }));
    const dlg = screen.getByRole('dialog', { name: 'Thoát và xóa dữ liệu' });
    expect(dlg.textContent).not.toMatch(/kế hoạch chưa đồng bộ/);
    act(() => {
      useSync.setState({
        meta: { t1: { syncedVersion: 0, dirty: true, pendingDelete: false, conflict: false } },
      });
    });
    expect(dlg.textContent).toMatch(/1 kế hoạch chưa đồng bộ/);
  });

  it('"Thoát trên các thiết bị khác" does not fire when the network drops mid-dialog', async () => {
    const spy = vi.spyOn(api, 'logoutOthers').mockResolvedValue({ ok: true });
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Thoát trên các thiết bị khác/ }));
    // Online when the dialog opened — then the signal drops before the confirm tap.
    act(() => {
      useSync.setState({ online: false });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Thoát trên các máy khác' }));
    });
    expect(spy).not.toHaveBeenCalled();
    expect(useToast.getState().toast?.message).toMatch(/Cần mạng/);
  });
});

describe('F19 · landscape phone frame', () => {
  it('main bottom padding matches the floating FAB (pb = FAB bottom + height + 12px)', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const main = document.querySelector('main');
    // Landscape phone: FAB bottom 3.75rem (60px) + h-10 (40px) + 12px = 112px = 7rem
    // (review UI-2: the day-end content slid under the FAB at the old 5.5rem).
    expect(main?.className).toContain(
      'max-lg:[@media(max-height:480px)]:pb-[calc(7rem+env(safe-area-inset-bottom))]',
    );
    // Portrait keeps 9rem: 4.75rem (76px) + h-14 (56px) + 12px = 144px.
    expect(main?.className).toContain('pb-[calc(9rem+env(safe-area-inset-bottom))]');
    // Desktop: bottom-6 (24px) + h-14 (56px) + 12px = 92px = 5.75rem — found overlapped in a
    // real 1366px screenshot (the map pane's last "Tìm tọa độ" sat under the FAB).
    expect(main?.className).toContain('lg:pb-[calc(5.75rem+env(safe-area-inset-bottom))]');
  });
});

describe('Segmented control', () => {
  it('exposes aria-pressed on the thumbs and a labelled group', () => {
    render(
      <Segmented label="Kiểu xem">
        <Segment active onClick={() => {}}>
          Thẻ
        </Segment>
        <Segment active={false} onClick={() => {}}>
          Bảng
        </Segment>
      </Segmented>,
    );
    expect(screen.getByRole('group', { name: 'Kiểu xem' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Thẻ' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Bảng' }).getAttribute('aria-pressed')).toBe('false');
  });
});
