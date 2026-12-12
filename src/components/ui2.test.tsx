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
import { btnDanger, btnGhost, btnPrimary, btnSecondary, MENU_ITEM_CLS, pickerCls } from './ui';
import { DayHeader } from '../features/itinerary/DayHeader';
import { TripPage } from '../features/itinerary/TripPage';
import { TripsPage } from '../features/trips/TripsPage';
import { StartSkeleton } from './StartSkeleton';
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
    expect(pickerCls(true)).toContain('bg-brand-400');
    expect(pickerCls(true)).toContain('text-brand-900');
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
      expect(el.className).toContain('bg-brand-400');
      expect(el.className).toContain('text-brand-900');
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
  const tokens = (cls: string) => cls.split(/\s+/).filter(Boolean);
  // Parse the numbers out of the STATIC class strings (Tailwind can only see literals, so
  // ui.ts keeps them verbatim — the test re-derives the formula instead of hardcoding it).
  const num = (cls: string, re: RegExp) => {
    const m = cls.match(re);
    if (!m) throw new Error(`pattern ${re} not found in: ${cls.slice(0, 120)}`);
    return parseFloat(m[1]!);
  };
  const CLEARANCE_REM = 0.75; // 12 px gap between the FAB's top edge and the content end

  it('speed dial: bottom padding is uniform across tabs (one dial on every tab)', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const main = () => tokens(document.querySelector('main')!.className);
    for (const tab of ['Hôm nay', 'Đặt chỗ', 'Chuẩn bị', 'Chi tiêu', 'Lịch trình']) {
      fireEvent.click(screen.getByRole('button', { name: tab }));
      expect(document.querySelector('[data-fab]'), tab).toBeTruthy();
      expect(main(), tab).toContain('pb-[calc(9rem+env(safe-area-inset-bottom))]');
      expect(main(), tab).toContain(
        'max-lg:[@media(max-height:480px)]:pb-[calc(7rem+env(safe-area-inset-bottom))]',
      );
    }
  });

  it('main bottom padding matches the floating speed dial (pb ≥ dial bottom + height + 12px)', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const main = document.querySelector('main');
    expect(main).toBeTruthy();
    const cls = main!.className;

    // Exact tokens first — substring matching must not confuse pb with its prefixed variants.
    expect(tokens(cls)).toContain('pb-[calc(9rem+env(safe-area-inset-bottom))]');
    expect(tokens(cls)).toContain(
      'max-lg:[@media(max-height:480px)]:pb-[calc(7rem+env(safe-area-inset-bottom))]',
    );
    expect(tokens(cls)).toContain('lg:pb-[calc(5.75rem+env(safe-area-inset-bottom))]');

    // Then the formula itself, parsed from the RENDERED dial — the positioned wrapper
    // carries the bottom offsets, the + button carries the heights — so editing either
    // side is caught. Portrait: bare bottom-[calc(Xrem…)] / h-N; landscape: 480px variants.
    const dialWrapCls = document.querySelector('[data-fab]')!.parentElement!.className;
    const BTN_CLS = document.querySelector('[data-fab]')!.className;
    const cases = [
      {
        mode: 'portrait phone',
        bottom: num(dialWrapCls, /(?:^|\s)bottom-\[calc\(([\d.]+)rem/),
        height: num(BTN_CLS, /(?:^|\s)h-(\d+)(?:\s|$)/) * 0.25,
        pb: num(cls, /(?:^|\s)pb-\[calc\(([\d.]+)rem/),
      },
      {
        mode: 'landscape phone',
        bottom: num(dialWrapCls, /480px\)\]:bottom-\[calc\(([\d.]+)rem/),
        height: num(BTN_CLS, /480px\)\]:h-(\d+)(?:\s|$)/) * 0.25,
        pb: num(cls, /480px\)\]:pb-\[calc\(([\d.]+)rem/),
      },
      {
        mode: 'desktop',
        bottom: num(dialWrapCls, /lg:bottom-(\d+)(?:\s|$)/) * 0.25,
        height: num(BTN_CLS, /(?:^|\s)h-(\d+)(?:\s|$)/) * 0.25,
        pb: num(cls, /lg:pb-\[calc\(([\d.]+)rem/),
      },
    ];
    for (const c of cases) {
      expect(
        c.pb + 1e-9,
        `${c.mode}: pb ${c.pb}rem must clear FAB bottom ${c.bottom}rem + height ${c.height}rem + ${CLEARANCE_REM}rem`,
      ).toBeGreaterThanOrEqual(c.bottom + c.height + CLEARANCE_REM);
    }
  });

  it('every route header agrees on the landscape h-10 variant (no 16px skeleton jump)', () => {
    const LANDSCAPE_H = 'max-lg:[@media(max-height:480px)]:h-10';
    const trip = seed();

    const { unmount: u1 } = render(<StartSkeleton />);
    const skeletonHeader = document.querySelector('.h-14');
    expect(skeletonHeader?.className.split(/\s+/)).toContain(LANDSCAPE_H);
    u1();

    const { unmount: u2 } = render(<TripPage id={trip.id} />);
    const tripHeaderInner = document.querySelector('header .h-14');
    expect(tripHeaderInner?.className.split(/\s+/)).toContain(LANDSCAPE_H);
    u2();

    render(<TripsPage />);
    const tripsHeaderInner = document.querySelector('header .h-14');
    expect(tripsHeaderInner?.className.split(/\s+/)).toContain(LANDSCAPE_H);
  });
});

describe('shared menu keyboard (GĐ 8 UI-3)', () => {
  it('AccountMenu arrows SKIP the disabled item while offline', () => {
    useSync.setState({ online: false });
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    const items = screen
      .getAllByRole('menuitem')
      .filter((el) => !(el as HTMLButtonElement).disabled);
    // focus starts on the first actionable item; ArrowDown must land on the NEXT non-disabled one
    // (issue #99 put "Góp ý / Báo lỗi" first: the disabled item now follows "Thoát").
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    expect(document.activeElement?.textContent).toBe('Thoát');
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[2]);
    expect((document.activeElement as HTMLButtonElement).disabled).toBe(false);
  });

  it('AccountMenu Escape closes and returns focus to the trigger', () => {
    render(<AccountMenu />);
    const trigger = screen.getByRole('button', { name: 'Tài khoản bob' });
    fireEvent.click(trigger);
    expect(screen.queryAllByRole('menuitem').length).toBeGreaterThan(0);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
    expect(document.activeElement).toBe(trigger);
  });

  it('CardMenu opens with focus inside, Home/End jump, Escape returns focus to the … button', () => {
    const trip = createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-03' });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripsPage />);
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    fireEvent.click(trigger);
    const first = screen.getByRole('menuitem', { name: /Đổi tên/ });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: 'End' });
    expect((document.activeElement as HTMLElement).textContent).toMatch(/Xóa kế hoạch/);
    fireEvent.keyDown(document, { key: 'Home' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
    expect(document.activeElement).toBe(trigger);
  });

  it('CardMenu: Shift+Tab back to ⋯ then ArrowUp lands on the LAST item, not the one before', () => {
    const trip = createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-03' });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripsPage />);
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    fireEvent.click(trigger);
    trigger.focus(); // Shift+Tab from the first item: still inside the root → menu stays open
    expect(screen.getAllByRole('menuitem').length).toBe(4);
    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect((document.activeElement as HTMLElement).textContent).toMatch(/Xóa kế hoạch/);
    trigger.focus();
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect((document.activeElement as HTMLElement).textContent).toMatch(/Đổi tên/);
  });

  it('CardMenu has a name, fits the viewport and opens upwards near the bottom edge', () => {
    const trip = createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-03' });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripsPage />);
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    Object.defineProperty(window, 'innerHeight', { value: 640, configurable: true });
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
      top: 560,
      bottom: 596,
    } as DOMRect);
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu', { name: 'Thao tác với “Quy Nhơn”' });
    expect(menu.className).toContain('bottom-full');
    expect(menu.className).toContain('overflow-y-auto');
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
  });

  it('AccountMenu: an item that opens a confirm first parks focus on the account button (review UI-4)', () => {
    render(<AccountMenu />);
    const trigger = screen.getByRole('button', { name: 'Tài khoản bob' });
    for (const name of [
      'Thoát',
      /Thoát trên các thiết bị khác/,
      /Thoát và xóa dữ liệu/,
      /Xóa tài khoản/,
    ]) {
      fireEvent.click(trigger);
      const seen: (Element | null)[] = [];
      const proto = HTMLDialogElement.prototype;
      const show = proto.showModal;
      proto.showModal = function (this: HTMLDialogElement) {
        seen.push(document.activeElement); // what the native dialog will restore on close
        show.call(this);
      };
      try {
        fireEvent.click(screen.getByRole('menuitem', { name }));
      } finally {
        proto.showModal = show;
      }
      expect(seen[0], String(name)).toBe(trigger);
      fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    }
  });

  it('CardMenu: an item that opens a dialog first parks focus on ⋯ (dialog returns it there)', () => {
    const trip = createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-03' });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripsPage />);
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    fireEvent.click(trigger);
    const seen: (Element | null)[] = [];
    const proto = HTMLDialogElement.prototype;
    const show = proto.showModal;
    proto.showModal = function (this: HTMLDialogElement) {
      seen.push(document.activeElement); // what the native dialog will restore on close
      show.call(this);
    };
    try {
      fireEvent.click(screen.getByRole('menuitem', { name: /Đổi tên/ }));
    } finally {
      proto.showModal = show;
    }
    expect(seen[0]).toBe(trigger);
  });

  it('a past trip fades its content, not the card (no stacking context trapping the menu)', () => {
    const trip = createTrip({ name: 'Đã đi', startDate: '2020-01-01', endDate: '2020-01-03' });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Đã qua/ }));
    const trigger = screen.getByRole('button', { name: /Thao tác với “Đã đi”/ });
    const card = trigger.parentElement!.parentElement!;
    expect(card.className).not.toContain('opacity');
    expect(card.querySelector('a')!.className).toContain('opacity-90');
  });

  it('pointer down outside closes the menu', () => {
    const trip = createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-03' });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    expect(screen.queryAllByRole('menuitem').length).toBeGreaterThan(0);
    fireEvent.pointerDown(document.body);
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
  });
});

describe('menu items (review round 3)', () => {
  it('MENU_ITEM_CLS carries the shared focus ring like BTN_BASE/picker items', () => {
    expect(MENU_ITEM_CLS.split(/\s+/)).toContain('focus-visible:ring-2');
    expect(MENU_ITEM_CLS.split(/\s+/)).toContain('outline-none');
  });

  it('the card menu danger row hovers red, never slate', () => {
    // Far-future dates: the card must land in the expanded "Sắp tới" group — a past trip
    // starts collapsed and its ⋯ button is not in the DOM.
    const trip = createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-03' });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    const del = screen.getByRole('menuitem', { name: /Xóa kế hoạch/ });
    const cls = del.className.split(/\s+/);
    expect(cls).toContain('hover:bg-red-50');
    expect(cls).not.toContain('hover:bg-slate-50');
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
