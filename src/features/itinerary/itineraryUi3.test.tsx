// @vitest-environment jsdom
/**
 * GĐ 8 UI-3 "Lịch trình": day colours (1b), the F9 card contract, DayTabs keyboard +
 * edge fade (F16), keyboard-usable map markers (F5) and the width contract (F24).
 */
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../store/auth';
import { useSync } from '../../store/sync';
import { addActivity, createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubScrollIntoView } from '../../test/jsdom';
import type { Activity, Trip } from '../../types/trip';
import { ActivityCard, NumberBadge } from './ActivityCard';
import { DAY_COLORS } from './dayColors';
import { DayTabs } from './DayTabs';
import { markerElement } from '../map/maplibre';
import { TripPage } from './TripPage';
import { SpeedDial } from '../../components/SpeedDial';
import { LIMITS } from '../../types/limits';
import { useToast } from '../../store/toast';
import { Wallet } from 'lucide-react';
import { normName, useDuplicateConfirm } from '../../components/useDuplicateConfirm';
import { Toaster } from '../../components/Toaster';
import { todayInVietnam } from '../../lib/dates';

vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

// dnd-kit needs a few browser APIs jsdom lacks; the droppable tab still renders fine.
vi.mock('@dnd-kit/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@dnd-kit/core')>()),
  useDroppable: () => ({ setNodeRef: () => {}, isOver: false, active: null }),
}));

const act_ = (over: Partial<Activity>): Activity => ({
  id: 'x',
  title: 'Điểm',
  category: 'sight',
  status: 'planned',
  ...over,
});

function seed(): Trip {
  const trip = createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-06' });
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
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('1b · day colours on the order dot', () => {
  const render_ = (status: Activity['status'], dayIndex: number) =>
    render(<NumberBadge activity={act_({ status })} index={0} dayIndex={dayIndex} />).container
      .firstElementChild!;

  it('background follows the day, wrapping after 4', () => {
    expect(render_('planned', 0).className).toContain('bg-(--color-day-1)');
    expect(render_('planned', 3).className).toContain('bg-(--color-day-4)');
    // Day 5 (index 4) wraps to the day-1 colour.
    expect(render_('planned', 4).className).toContain('bg-(--color-day-1)');
  });

  it('status is never colour-only: done = ✓, skipped = struck number on an outlined dot', () => {
    const done = render_('done', 0);
    expect(done.textContent).not.toBe('1');
    expect(done.querySelector('svg')).toBeTruthy(); // the Check glyph
    const skipped = render_('skipped', 0);
    // Outlined, not faded: an opacity fade drops the white number below 4.5:1.
    expect(skipped.className).not.toContain('opacity');
    expect(skipped.className).toContain('bg-white');
    expect(skipped.querySelector('.line-through')).toBeTruthy();
    // …and both keep the DAY colour, not a status colour.
    expect(done.className).toContain('bg-(--color-day-1)');
    expect(skipped.className).toContain('border-(--color-day-1)');
    expect(skipped.className).toContain('text-(--color-day-1)');
  });

  it('DAY_COLORS matches --color-day-N in index.css one to one', () => {
    const css = readFileSync('src/index.css', 'utf8');
    DAY_COLORS.forEach((hex, i) => {
      const m = css.match(new RegExp(`--color-day-${i + 1}:\\s*(#[0-9a-fA-F]{6})`));
      expect(m?.[1]?.toLowerCase(), `--color-day-${i + 1}`).toBe(hex.toLowerCase());
    });
  });

  it('every day colour keeps white text ≥ 4.5:1 and the marker ≥ 3:1 on a light basemap', () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    for (const hex of DAY_COLORS) {
      expect(contrast(hex, '#ffffff'), `white on ${hex}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex, '#f2efe9'), `${hex} on light basemap`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('F16 · DayTabs keyboard + edge fade', () => {
  const days = seed().days;

  it('roving tabindex: only the selected tab is in the Tab order', () => {
    render(<DayTabs days={days} current={1} today="" onSelect={() => {}} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1, -1, -1]);
  });

  it('ArrowRight/Home/End switch the day and move focus (automatic activation)', () => {
    const onSelect = vi.fn();
    render(<DayTabs days={days} current={1} today="" onSelect={onSelect} />);
    const list = screen.getByRole('tablist');
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(onSelect).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(list, { key: 'Home' });
    expect(onSelect).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(list, { key: 'End' });
    expect(onSelect).toHaveBeenLastCalledWith(5);
  });

  it('the edge fade follows the scroll state — only where content remains', () => {
    const { container } = render(<DayTabs days={days} current={0} today="" onSelect={() => {}} />);
    const el = container.querySelector('[role="tablist"]') as HTMLElement;
    // Scrolled to the very start with more content on the right: right fade only.
    Object.defineProperty(el, 'scrollLeft', { value: 0, configurable: true });
    Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });
    Object.defineProperty(el, 'scrollWidth', { value: 600, configurable: true });
    fireEvent.scroll(el);
    expect(el.className).toContain('mask-r-from-88%');
    expect(el.className).not.toContain('mask-x-from-88%');
    // Middle: both edges fade.
    Object.defineProperty(el, 'scrollLeft', { value: 200, configurable: true });
    fireEvent.scroll(el);
    expect(el.className).toContain('mask-x-from-88%');
    // End: left fade only. Nothing scrollable: no fade at all.
    Object.defineProperty(el, 'scrollLeft', { value: 400, configurable: true });
    fireEvent.scroll(el);
    expect(el.className).toContain('mask-l-from-88%');
    Object.defineProperty(el, 'scrollWidth', { value: 200, configurable: true });
    Object.defineProperty(el, 'scrollLeft', { value: 0, configurable: true });
    fireEvent.scroll(el);
    expect(el.className).not.toMatch(/mask-[lxr]-from/);
  });

  it('scroll arrows appear only where the strip actually scrolls, and scroll smoothly', () => {
    const { container } = render(<DayTabs days={days} current={0} today="" onSelect={() => {}} />);
    const el = container.querySelector('[role="tablist"]') as HTMLElement;
    const scrollBy = vi.fn();
    Object.defineProperty(el, 'scrollBy', { value: scrollBy, configurable: true });
    // Nothing scrollable: no arrow at all.
    Object.defineProperty(el, 'scrollLeft', { value: 0, configurable: true });
    Object.defineProperty(el, 'clientWidth', { value: 600, configurable: true });
    Object.defineProperty(el, 'scrollWidth', { value: 600, configurable: true });
    fireEvent.scroll(el);
    expect(screen.queryByRole('button', { name: /Cuộn/ })).toBeNull();
    // Overflow to the right only: forward arrow — a tap scrolls +75 % of the viewport, smooth.
    Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });
    Object.defineProperty(el, 'scrollWidth', { value: 600, configurable: true });
    fireEvent.scroll(el);
    expect(screen.queryByRole('button', { name: 'Cuộn về các ngày trước' })).toBeNull();
    const fwd = screen.getByRole('button', { name: 'Cuộn tới các ngày sau' });
    fireEvent.click(fwd);
    expect(scrollBy).toHaveBeenCalledWith({ left: 150, behavior: 'smooth' });
    // Mid-strip: both arrows; the back arrow scrolls the same step negative.
    Object.defineProperty(el, 'scrollLeft', { value: 200, configurable: true });
    fireEvent.scroll(el);
    const back = screen.getByRole('button', { name: 'Cuộn về các ngày trước' });
    fireEvent.click(back);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -150, behavior: 'smooth' });
    // Far end: the forward arrow is gone — no dead-end button.
    Object.defineProperty(el, 'scrollLeft', { value: 400, configurable: true });
    fireEvent.scroll(el);
    expect(screen.queryByRole('button', { name: 'Cuộn tới các ngày sau' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cuộn về các ngày trước' })).toBeTruthy();
  });

  it('each tab carries the day colour dot', () => {
    render(<DayTabs days={days} current={0} today="" onSelect={() => {}} />);
    const first = screen.getAllByRole('tab')[0]!;
    expect(first.querySelector(`.${CSS.escape('bg-(--color-day-1)')}`)).toBeTruthy();
  });
});

describe('F5 · keyboard-usable map markers', () => {
  it('activity markers are buttons with a Vietnamese label and the day class', () => {
    const el = markerElement(3, 'done', {
      dayIndex: 1,
      title: 'Chợ Bến Thành',
      statusLabel: 'Đã đi',
    });
    expect(el.getAttribute('role')).toBe('button');
    expect(el.tabIndex).toBe(0);
    expect(el.getAttribute('aria-label')).toBe('Điểm 3: Chợ Bến Thành, Đã đi');
    const inner = el.firstElementChild!;
    expect(inner.className).toContain('mk-day-2');
    expect(inner.textContent).toBe('✓'); // done = glyph, never colour-only
  });

  it('the pick marker stays inert — no role, no tabIndex', () => {
    const el = markerElement(null, 'pick');
    expect(el.getAttribute('role')).toBeNull();
    expect(el.tabIndex).toBe(-1);
  });
});

describe('F24 · width contract', () => {
  it('header/nav of TripPage keep max-w-7xl while one-column tabs use max-w-3xl', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const headerInner = document.querySelector('header .max-w-7xl');
    expect(headerInner).toBeTruthy();
    const navInner = document.querySelector('nav .max-w-7xl, header + nav .max-w-7xl');
    expect(navInner ?? document.querySelector('.max-w-7xl.gap-1')).toBeTruthy();
    const main = document.querySelector('main');
    expect(main?.className).toContain('max-w-7xl');
    const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
    // The plan tab is the wide one (list + map) — no one-column wrapper there.
    fireEvent.click(within(nav()).getByRole('button', { name: 'Lịch trình' }));
    expect(document.querySelector('main > .max-w-3xl')).toBeNull();
    // Every one-column tab sits in the SAME 3xl wrapper while header/nav keep 7xl.
    for (const tab of ['Hôm nay', 'Đặt chỗ', 'Chi tiêu', 'Chuẩn bị']) {
      fireEvent.click(within(nav()).getByRole('button', { name: tab }));
      expect(document.querySelector('main > .max-w-3xl'), tab).toBeTruthy();
      expect(document.querySelector('header .max-w-7xl'), tab).toBeTruthy();
      expect(document.querySelector('main')?.className, tab).toContain('max-w-7xl');
    }
  });
});

describe('speed dial — one + button on every tab (owner decision, supersedes contextual FABs)', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
  const fab = () => document.querySelector<HTMLElement>('[data-fab]')!;
  const openDial = () => {
    fireEvent.click(fab());
    return screen.getByRole('menu', { name: 'Thêm nhanh' });
  };

  it('exactly one circular aqua + button floats on EVERY tab', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    for (const tab of ['Lịch trình', 'Hôm nay', 'Đặt chỗ', 'Chi tiêu', 'Chuẩn bị']) {
      fireEvent.click(within(nav()).getByRole('button', { name: tab }));
      expect(document.querySelectorAll('[data-fab]'), tab).toHaveLength(1);
      expect(fab().className).toContain('bg-brand-400'); // Aqua Splash, owner-specified
      expect(fab().className).toContain('rounded-full');
    }
  });

  it('opens a menu with the 4 owner-specified quick actions in order + scrim, aria-expanded flips', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    expect(screen.queryByRole('menu')).toBeNull();
    const menu = openDial();
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual([
      '+ Hoạt động',
      '+ Chi tiêu',
      '+ Đặt chỗ',
      '+ Chuẩn bị',
    ]);
    expect(fab().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('dial-scrim')).toBeTruthy();
  });

  it('"Hoạt động" opens the shared ActivityDialog IN PLACE — the tab never jumps first', async () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Hôm nay' }));
    const menu = openDial();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Hoạt động/ }));
    expect(await screen.findByRole('dialog')).toBeDefined(); // the one shared add-activity flow
    // still on Hôm nay — flow B: forms open in place (owner decision)
    expect(
      within(nav()).getByRole('button', { name: 'Hôm nay' }).getAttribute('aria-current'),
    ).toBe('true');
  });

  it('"Chi tiêu" opens the expense form without leaving the current tab', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Hôm nay' }));
    const menu = openDial();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Chi tiêu/ }));
    expect(screen.getByRole('dialog')).toBeDefined();
    // still on Hôm nay — expenses is a modal flow, not a tab switch
    expect(
      within(nav()).getByRole('button', { name: 'Hôm nay' }).getAttribute('aria-current'),
    ).toBe('true');
  });

  it('"Đặt chỗ" and "+ Chuẩn bị" open their forms IN PLACE; cancel never navigates', async () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Hôm nay' }));
    const onToday = () =>
      within(nav()).getByRole('button', { name: 'Hôm nay' }).getAttribute('aria-current');

    let menu = openDial();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Đặt chỗ/ }));
    expect((await screen.findAllByRole('dialog')).length).toBeGreaterThan(0);
    expect(onToday()).toBe('true');
    // the booking form closes through the dialog's own X — cancel must go nowhere
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onToday()).toBe('true'); // cancel = go nowhere

    menu = openDial();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Chuẩn bị/ }));
    expect(await screen.findByRole('dialog', { name: 'Thêm món đồ' })).toBeDefined();
    expect(onToday()).toBe('true');
  });

  it('saving in place stays on the tab and toasts with "Xem" + "Hoàn tác"; Xem jumps by choice', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Hôm nay' }));
    const menu = openDial();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), {
      target: { value: 'Áo khoác lạnh' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));

    // stays on Hôm nay; the toast confirms with both actions
    expect(
      within(nav()).getByRole('button', { name: 'Hôm nay' }).getAttribute('aria-current'),
    ).toBe('true');
    const toast = useToast.getState().toast;
    expect(toast?.message).toContain('Áo khoác lạnh');
    expect(toast?.undo).toBeTruthy();
    expect(toast?.action?.label).toBe('Xem');

    // "Xem" navigates BY CHOICE — and the item is really there
    act(() => {
      toast?.action?.onClick();
    });
    expect(
      within(nav()).getByRole('button', { name: 'Chuẩn bị' }).getAttribute('aria-current'),
    ).toBe('true');
    // scope to <main>: the still-open toast carries the same words in its message
    const main = () => within(document.querySelector('main')!);
    expect(main().getByText('Áo khoác lạnh')).toBeDefined();

    // "Hoàn tác" removes it again (braces: undo returns updateTrip's promise — must not
    // leak into act(), same as the undo tests in today/expenses). DOM re-render of a
    // store update is asserted at store level here — the established repo pattern.
    act(() => {
      toast?.undo?.();
    });
    expect(useTrips.getState().trips[0]!.checklist).toHaveLength(0);
  });

  it('a quick-add saved while ALREADY on the target tab still offers "Xem" — it scrolls to the item and flashes it', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    const scrolled: (string | undefined)[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push((this as HTMLElement).dataset.revealId);
    }) as never;
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    const menu = openDial();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), {
      target: { value: 'Kem chống nắng' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    // Xem is ALWAYS there: being on the right tab never guarantees the item is visible
    // (long lists, multi-day itinerary) — consistency beats guessing the hidden rule.
    const toast = useToast.getState().toast;
    expect(toast?.action?.label).toBe('Xem');
    expect(toast?.undo).toBeTruthy();
    await act(async () => {
      toast?.action?.onClick();
      // the reveal poll (50 ms interval) must find the row, scroll it and flash it
      await new Promise((r) => setTimeout(r, 150));
    });
    const item = useTrips.getState().trips[0]!.checklist.find((c) => c.text === 'Kem chống nắng')!;
    const row = document.querySelector(`[data-reveal-id="${item.id}"]`)!;
    expect(row.classList.contains('reveal-flash')).toBe(true);
    expect(scrolled).toContain(item.id);
  });

  it('Xem on an activity jumps the itinerary to the activity’s own day before flashing', async () => {
    const trip = seed(); // 6 days — the picker target (days[2]) differs from the day on screen
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const menu = openDial();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Hoạt động/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động|Hoạt động/), {
      target: { value: 'Hồ Xuân Hương' },
    });
    // pick the LAST day in the dialog's day picker — not the day on screen
    const daySelect = within(dialog).getByLabelText(/Ngày/);
    fireEvent.change(daySelect, { target: { value: trip.days[2]!.id } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ }));
    const toast = useToast.getState().toast;
    expect(toast?.action?.label).toBe('Xem');
    act(() => {
      toast?.action?.onClick();
    });
    const added = useTrips
      .getState()
      .trips[0]!.days.flatMap((d) => d.activities)
      .find((a) => a.title === 'Hồ Xuân Hương')!;
    // The card mounts only after the itinerary's extra day-switch render, so the reveal
    // poll (not the immediate attempt) is what flashes it — waitFor polls with real
    // timers outside act, the idiomatic RTL answer to interval-driven behavior.
    await waitFor(() =>
      expect(document.getElementById(`card-${added.id}`)?.classList.contains('reveal-flash')).toBe(
        true,
      ),
    );
  });

  it('Escape and scrim click both close the menu', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    openDial();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    openDial();
    fireEvent.click(screen.getByTestId('dial-scrim'));
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('speed dial — review round 5 (auto-reveal + duplicate guard)', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
  const openDial = () => {
    fireEvent.click(document.querySelector<HTMLElement>('[data-fab]')!);
    return screen.getByRole('menu');
  };
  const addChecklistViaDial = async (name: string) => {
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: name } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
  };

  it('saving while ALREADY on the target tab auto-flashes the row — no Xem tap needed', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    await addChecklistViaDial('Kem chống nắng');
    const item = useTrips.getState().trips[0]!.checklist.find((c) => c.text === 'Kem chống nắng')!;
    // immediate-attempt path: the row is already mounted, the flash lands without any tap
    await waitFor(() =>
      expect(
        document.querySelector(`[data-reveal-id="${item.id}"]`)?.classList.contains('reveal-flash'),
      ).toBe(true),
    );
  });

  it('duplicate checklist name via the dial pauses on a confirm; "Thêm nữa" adds, Hủy does not', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    await addChecklistViaDial('Ô dù');
    await addChecklistViaDial('ô  Dù'); // whitespace + case variants count as the same name
    // still one item — the add is paused behind the confirm
    expect(
      useTrips.getState().trips[0]!.checklist.filter((c) => /ô dù/i.test(c.text)),
    ).toHaveLength(1);
    const confirm = await screen.findByRole('dialog', { name: 'Đã có món trùng tên' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Hủy' }));
    expect(useTrips.getState().trips[0]!.checklist).toHaveLength(1);
    // Hủy = "I don't want this": the stale text is cleared for the user (owner feedback)
    const form = screen.getByRole('dialog', { name: 'Thêm món đồ' });
    expect((within(form).getByLabelText(/Món cần mang/) as HTMLInputElement).value).toBe('');

    await addChecklistViaDial('Ô dù');
    const confirm2 = await screen.findByRole('dialog', { name: 'Đã có món trùng tên' });
    fireEvent.click(within(confirm2).getByRole('button', { name: 'Thêm nữa' }));
    expect(useTrips.getState().trips[0]!.checklist).toHaveLength(2);
  });

  it('duplicate guard also covers the docked checklist bar', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    const bar = await screen.findByTestId('checklist-add-bar');
    const type = (name: string) => {
      fireEvent.change(within(bar).getByLabelText('Món cần mang'), { target: { value: name } });
      fireEvent.click(within(bar).getByRole('button', { name: 'Thêm món' }));
    };
    type('Kính râm');
    type('Kính râm');
    expect(useTrips.getState().trips[0]!.checklist).toHaveLength(1);
    const confirm = await screen.findByRole('dialog', { name: 'Đã có món trùng tên' });
    // cancel first: the typed text must not linger in the bar
    fireEvent.click(within(confirm).getByRole('button', { name: 'Hủy' }));
    expect((within(bar).getByLabelText('Món cần mang') as HTMLInputElement).value).toBe('');
    expect(useTrips.getState().trips[0]!.checklist).toHaveLength(1);
    type('Kính râm');
    const confirm2 = await screen.findByRole('dialog', { name: 'Đã có món trùng tên' });
    fireEvent.click(within(confirm2).getByRole('button', { name: 'Thêm nữa' }));
    expect(useTrips.getState().trips[0]!.checklist).toHaveLength(2);
  });

  it('duplicate booking title pauses on confirm; expenses never guard (legit repeats)', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const addBooking = async (title: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Đặt chỗ/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Thêm đặt chỗ' });
      fireEvent.change(within(dialog).getByLabelText(/^Tên/), { target: { value: title } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    };
    await addBooking('Vé máy bay SGN-DAD');
    await addBooking('Vé máy bay SGN-DAD');
    expect(useTrips.getState().trips[0]!.bookings).toHaveLength(1);
    const confirm = await screen.findByRole('dialog', { name: 'Đã có đặt chỗ trùng tên' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Thêm nữa' }));
    expect(useTrips.getState().trips[0]!.bookings).toHaveLength(2);
  });

  it('same-day duplicate activity title pauses; the SAME title on another day does not', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const addActivity = async (title: string, dayId?: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động/), {
        target: { value: title },
      });
      if (dayId)
        fireEvent.change(within(dialog).getByLabelText(/Ngày/), { target: { value: dayId } });
      fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ }));
    };
    const day1 = trip.days[0]!.id;
    const day2 = trip.days[1]!.id;
    await addActivity('Ăn sáng', day1);
    // same day + same title → guard
    await addActivity('Ăn sáng', day1);
    const confirm = await screen.findByRole('dialog', { name: 'Đã có hoạt động trùng tên' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Hủy' }));
    expect(useTrips.getState().trips[0]!.days[0]!.activities).toHaveLength(1);
    // another day + same title → NO guard, adds straight away (daily repeats are legit)
    await addActivity('Ăn sáng', day2);
    expect(screen.queryByRole('dialog', { name: 'Đã có hoạt động trùng tên' })).toBeNull();
    expect(useTrips.getState().trips[0]!.days[1]!.activities).toHaveLength(1);
  });
});

describe('speed dial — review UI-6', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
  const fab = () => document.querySelector<HTMLElement>('[data-fab]')!;
  const acts = (n = 3) =>
    Array.from({ length: n }, (_, i) => ({
      key: `k${i}`,
      label: `Mục ${i}`,
      icon: Wallet,
      tint: 'dial-expense',
      onSelect: vi.fn(),
    }));

  it('an action that opens a form parks focus on + first (the dialog returns it there)', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Hôm nay' }));
    fireEvent.click(fab());
    const seen: (Element | null)[] = [];
    const proto = HTMLDialogElement.prototype;
    const show = proto.showModal;
    proto.showModal = function (this: HTMLDialogElement) {
      seen.push(document.activeElement); // what the native dialog will restore on close
      show.call(this);
    };
    try {
      fireEvent.click(screen.getByRole('menuitem', { name: /Chi tiêu/ }));
    } finally {
      proto.showModal = show;
    }
    expect(seen[0]).toBe(fab());
  });

  it('focus is already on + when an action runs (independent of effect order)', () => {
    const seen: (Element | null)[] = [];
    const list = acts();
    list[1]!.onSelect.mockImplementation(() => void seen.push(document.activeElement));
    render(<SpeedDial actions={list} />);
    fireEvent.click(fab());
    fireEvent.click(screen.getAllByRole('menuitem')[1]!);
    expect(seen[0]).toBe(fab());
  });

  it('hidden while open (sync conflict) comes back CLOSED, without its scrim', () => {
    const { rerender } = render(<SpeedDial actions={acts()} />);
    fireEvent.click(fab());
    expect(screen.getByTestId('dial-scrim')).toBeTruthy();
    rerender(<SpeedDial actions={acts()} hidden />);
    expect(document.querySelector('[data-fab]')).toBeNull();
    rerender(<SpeedDial actions={acts()} />);
    expect(screen.queryByTestId('dial-scrim')).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(fab().getAttribute('aria-expanded')).toBe('false');
  });

  it('lifted (Chuẩn bị) rides above the docked bar on phones only — lg:bottom-6 on desktop', () => {
    render(<SpeedDial actions={acts()} lifted />);
    const cls = fab().parentElement!.className.split(/\s+/);
    expect(cls).toContain('bottom-[calc(9.5rem+env(safe-area-inset-bottom))]');
    expect(cls).toContain('lg:bottom-6');
  });

  it('menu keyboard: arrows / Home / End move between actions; Escape returns to +', () => {
    render(<SpeedDial actions={acts()} />);
    fireEvent.click(fab());
    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(document, { key: 'End' });
    expect(document.activeElement).toBe(items[2]);
    fireEvent.keyDown(document, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(fab());
  });

  it('Tab out of the dial closes it and leaves focus where Tab went (no focus behind the scrim)', () => {
    render(
      <>
        <SpeedDial actions={acts()} />
        <button type="button">Sau</button>
      </>,
    );
    fireEvent.click(fab());
    const after = screen.getByRole('button', { name: 'Sau' });
    const item = screen.getAllByRole('menuitem')[2]!;
    act(() => {
      after.focus();
      fireEvent.focusOut(item, { relatedTarget: after });
    });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByTestId('dial-scrim')).toBeNull();
    expect(document.activeElement).toBe(after);
  });

  it('a scrim tap still hands focus back to +', () => {
    render(<SpeedDial actions={acts()} />);
    fireEvent.click(fab());
    act(() => {
      (document.activeElement as HTMLElement).blur(); // a tap on the scrim focuses nothing
    });
    fireEvent.click(screen.getByTestId('dial-scrim'));
    expect(document.activeElement).toBe(fab());
  });

  it('"+ Đặt chỗ" on a FULL booking list says why nothing opened', async () => {
    const base = seed();
    const full = {
      ...base,
      bookings: Array.from({ length: LIMITS.bookings }, (_, i) => ({
        id: `b${i}`,
        type: 'other' as const,
        title: `B${i}`,
        start: '2099-01-01',
      })),
    } as Trip;
    useTrips.setState({ trips: [full] });
    useToast.setState({ toast: null });
    render(<TripPage id={full.id} />);
    fireEvent.click(document.querySelector<HTMLElement>('[data-fab]')!);
    fireEvent.click(screen.getByRole('menuitem', { name: /Đặt chỗ/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useToast.getState().toast?.message).toBe(
      'Đã đủ số đặt chỗ tối đa — xóa bớt để thêm mới',
    );
  });

  it('dial tints derive from the cat tokens (no raw hex) and booking is not the red coral', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const rules = css.match(/\.dial-(activity|expense|booking|item)\s*\{[^}]*\}/g)!;
    expect(rules).toHaveLength(4);
    for (const r of rules) {
      expect(r).not.toMatch(/#[0-9a-fA-F]{3,6}/);
      expect(r).toContain('var(--color-cat-');
    }
    const booking = rules.find((r) => r.startsWith('.dial-booking'))!;
    expect(booking).not.toContain('cat-food');
  });
});

describe('speed dial — review UI-6 round 2', () => {
  const fab = () => document.querySelector<HTMLElement>('[data-fab]')!;
  const acts = () =>
    [0, 1, 2, 3].map((i) => ({
      key: `k${i}`,
      label: `Mục ${i}`,
      icon: Wallet,
      tint: 'dial-expense',
      onSelect: vi.fn(),
    }));

  it('a scrim tap closes on its CLICK — pointerdown never reaches the hook (no click-through)', () => {
    const under = vi.fn();
    render(
      <>
        <button type="button" onPointerDown={under}>
          Dưới
        </button>
        <SpeedDial actions={acts()} />
      </>,
    );
    fireEvent.click(fab());
    const scrim = screen.getByTestId('dial-scrim');
    fireEvent.pointerDown(scrim);
    // Still open (and the scrim still covers the page) until the click itself.
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByTestId('dial-scrim')).toBe(scrim);
    fireEvent.click(scrim);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(under).not.toHaveBeenCalled();
  });

  it('a pointerdown elsewhere outside the dial still closes it (hook unchanged)', () => {
    render(<SpeedDial actions={acts()} />);
    fireEvent.click(fab());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('low screens: the action stack is height-capped and scrolls inside itself', () => {
    render(<SpeedDial actions={acts()} lifted />);
    fireEvent.click(fab());
    const cls = screen.getByRole('menu').className.split(/\s+/);
    expect(cls).toContain(
      'max-lg:[@media(max-height:480px)]:max-h-[calc(100dvh-12rem-env(safe-area-inset-bottom))]',
    );
    expect(cls).toContain('max-lg:[@media(max-height:480px)]:overflow-y-auto');
  });

  it('"+ Chuẩn bị" on a FULL checklist says why nothing opened (no dead form)', () => {
    const base = seed();
    const full = {
      ...base,
      checklist: Array.from({ length: LIMITS.checklist }, (_, i) => ({
        id: `c${i}`,
        text: `Món ${i}`,
        checked: false,
      })),
    } as Trip;
    useTrips.setState({ trips: [full] });
    useToast.setState({ toast: null });
    render(<TripPage id={full.id} />);
    fireEvent.click(fab());
    fireEvent.click(screen.getByRole('menuitem', { name: /Chuẩn bị/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useToast.getState().toast?.message).toBe(
      'Đã đủ số món tối đa — xóa bớt món cũ để thêm mới',
    );
  });
});

describe('speed dial — review UI-6 round 3', () => {
  const fab = () => document.querySelector<HTMLElement>('[data-fab]')!;
  const acts = () =>
    [0, 1].map((i) => ({
      key: `k${i}`,
      label: `Mục ${i}`,
      icon: Wallet,
      tint: 'dial-expense',
      onSelect: vi.fn(),
    }));

  it('every action shows a visible keyboard focus ring', () => {
    render(<SpeedDial actions={acts()} />);
    fireEvent.click(fab());
    for (const item of screen.getAllByRole('menuitem')) {
      expect(item.className).toContain('focus-visible:ring-2');
      expect(item.className).toContain('focus-visible:ring-brand-700');
    }
  });

  it('the + button announces a menu: aria-haspopup, aria-controls → the open menu', () => {
    render(<SpeedDial actions={acts()} />);
    expect(fab().getAttribute('aria-haspopup')).toBe('menu');
    expect(fab().getAttribute('aria-controls')).toBeNull(); // nothing to point at yet
    fireEvent.click(fab());
    expect(document.getElementById(fab().getAttribute('aria-controls')!)).toBe(
      screen.getByRole('menu'),
    );
  });

  it('the low-screen cap also subtracts the bottom safe area', () => {
    render(<SpeedDial actions={acts()} lifted />);
    fireEvent.click(fab());
    expect(screen.getByRole('menu').className.split(/\s+/)).toContain(
      'max-lg:[@media(max-height:480px)]:max-h-[calc(100dvh-12rem-env(safe-area-inset-bottom))]',
    );
  });
});

describe('speed dial — review UI-6 round 4', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
  const openDial = () => {
    fireEvent.click(document.querySelector<HTMLElement>('[data-fab]')!);
    return screen.getByRole('menu');
  };
  const selectedDay = () =>
    screen.getAllByRole('tab').findIndex((t) => t.getAttribute('aria-selected') === 'true');
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 20)));

  it('Xem jumps to the activity’s day ONCE — later edits and a tab round-trip keep the user’s day', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động|Hoạt động/), {
      target: { value: 'Ghềnh Ráng' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Ngày/), {
      target: { value: trip.days[2]!.id },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ }));
    act(() => {
      useToast.getState().toast?.action?.onClick();
    });
    await waitFor(() => expect(selectedDay()).toBe(2));

    fireEvent.click(screen.getAllByRole('tab')[0]!);
    await act(async () => {
      await useTrips
        .getState()
        .updateTrip(trip.id, (t) =>
          addActivity(t, t.days[4]!.id, { title: 'Khác', category: 'sight', status: 'planned' }),
        );
    });
    await tick();
    expect(selectedDay()).toBe(0);

    fireEvent.click(within(nav()).getByRole('button', { name: 'Đặt chỗ' }));
    fireEvent.click(within(nav()).getByRole('button', { name: 'Lịch trình' }));
    await tick();
    expect(selectedDay()).toBe(0);
  });

  it('Xem right after the auto flash restarts the animation (reflow between remove and add)', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: 'Mũ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    const item = useTrips.getState().trips[0]!.checklist[0]!;
    const row = () => document.querySelector(`[data-reveal-id="${item.id}"]`)!;
    await waitFor(() => expect(row().classList.contains('reveal-flash')).toBe(true));

    const reads = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get');
    act(() => {
      useToast.getState().toast?.action?.onClick();
    });
    await tick();
    expect(reads.mock.contexts).toContain(row());
    expect(row().classList.contains('reveal-flash')).toBe(true);
  });

  it('a new booking’s id is diffed against the store, not the last render', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Đặt chỗ/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/^Tên/), { target: { value: 'Khách sạn' } });
    // A sync pull lands between the last render and the save: inject it on the first
    // updateTrip call, before the save's own updater runs.
    const real = useTrips.getState().updateTrip;
    let injected = false;
    act(() =>
      useTrips.setState({
        updateTrip: (id, fn) => {
          if (!injected) {
            injected = true;
            useTrips.setState((st) => ({
              trips: st.trips.map((t) =>
                t.id === id
                  ? {
                      ...t,
                      bookings: [
                        {
                          id: 'pulled',
                          type: 'other',
                          title: 'Từ máy khác',
                          start: '2000-01-01T08:00',
                        },
                      ],
                    }
                  : t,
              ),
            }));
          }
          return real(id, fn);
        },
      }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    useTrips.setState({ updateTrip: real });
    act(() => {
      useToast.getState().toast?.undo?.();
    });
    expect(useTrips.getState().trips[0]!.bookings.map((b) => b.id)).toEqual(['pulled']);
  });

  it('"+ Hoạt động" on a trip with no days says why instead of crashing', () => {
    // An imported trip may carry no days (the schema has no minimum). Open it on Hôm nay
    // (an ongoing trip) — the dial is reachable from every tab.
    const today = todayInVietnam();
    const trip = { ...createTrip({ name: 'Rỗng', startDate: today, endDate: today }), days: [] };
    useTrips.setState({ trips: [trip], hydrated: true });
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useToast.getState().toast?.message).toContain('chưa có ngày');
  });

  it('the Lịch trình tab of a trip with no days shows an empty state instead of crashing', () => {
    const trip = { ...seed(), days: [] };
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripPage id={trip.id} />); // a future trip opens on Lịch trình
    expect(
      within(nav()).getByRole('button', { name: 'Lịch trình' }).getAttribute('aria-current'),
    ).toBe('true');
    expect(screen.getByText('Kế hoạch này chưa có ngày nào')).toBeDefined();
    // every other tab still renders for it
    for (const tab of ['Hôm nay', 'Đặt chỗ', 'Chi tiêu', 'Chuẩn bị', 'Lịch trình'])
      fireEvent.click(within(nav()).getByRole('button', { name: tab }));
    expect(screen.getByText('Kế hoạch này chưa có ngày nào')).toBeDefined();
  });

  it('confirming a duplicate does not also run its cancel callback', () => {
    const proceed = vi.fn();
    const onCancel = vi.fn();
    function Probe() {
      const { guard, dialog } = useDuplicateConfirm();
      return (
        <>
          <button onClick={() => guard(true, 'Ô dù', proceed, onCancel)}>go</button>
          {dialog}
        </>
      );
    }
    render(<Probe />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thêm nữa' }));
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(proceed).toHaveBeenCalledTimes(1);
  });
});

describe('speed dial — review UI-6 round 5', () => {
  const openDial = () => {
    fireEvent.click(document.querySelector<HTMLElement>('[data-fab]')!);
    return screen.getByRole('menu');
  };
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 20)));
  const addActivityViaDial = async (title: string, dayId: string) => {
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động|Hoạt động/), {
      target: { value: title },
    });
    fireEvent.change(within(dialog).getByLabelText(/Ngày/), { target: { value: dayId } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ }));
  };
  const xem = () =>
    act(() => {
      useToast.getState().toast?.action?.onClick();
    });
  const activityId = (title: string) =>
    useTrips
      .getState()
      .trips[0]!.days.flatMap((d) => d.activities)
      .find((a) => a.title === title)!.id;

  it('phone map pane: Xem switches back to the list so the card is shown and flashed', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const panes = screen.getByRole('group', { name: 'Lịch trình hoặc bản đồ' });
    fireEvent.click(within(panes).getByRole('button', { name: /Bản đồ/ }));
    const list = () => document.getElementById(`card-${activityId('Kỳ Co')}`)!.closest('section')!;
    await addActivityViaDial('Kỳ Co', trip.days[0]!.id);
    expect(list().className).toContain('hidden'); // saving alone never moves the user
    xem();
    await tick();
    expect(list().className).not.toContain('hidden');
  });

  it('Xem to another day clears a selection left on the old day', async () => {
    const trip = seed();
    useTrips.setState({
      trips: [
        addActivity(trip, trip.days[0]!.id, {
          title: 'Eo Gió',
          category: 'sight',
          status: 'planned',
        }),
      ],
    });
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const card = () => document.querySelector(`#card-${activityId('Eo Gió')} .cursor-pointer`)!;
    fireEvent.click(card());
    expect(card().className).toContain('border-brand-700'); // selected
    await addActivityViaDial('Kỳ Co', trip.days[3]!.id);
    xem();
    await tick();
    // back to day 1 through another Xem (which keeps a selection ON its target day) — the
    // jump to day 4 must already have dropped the day-1 selection
    await addActivityViaDial('Bãi Xép', trip.days[0]!.id);
    xem();
    await tick();
    expect(card().className).not.toContain('border-brand-700');
  });

  it('an activity whose day vanished before the save says so instead of closing silently', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const real = useTrips.getState().updateTrip;
    act(() =>
      useTrips.setState({
        updateTrip: (id, fn) => {
          // a sync pull removed day 3 right before the save's updater runs
          useTrips.setState((st) => ({
            trips: st.trips.map((t) =>
              t.id === id ? { ...t, days: t.days.filter((d) => d.id !== trip.days[2]!.id) } : t,
            ),
          }));
          return real(id, fn);
        },
      }),
    );
    await addActivityViaDial('Ghềnh Ráng', trip.days[2]!.id);
    act(() => useTrips.setState({ updateTrip: real }));
    expect(useToast.getState().toast?.message).toContain('Không thêm được');
  });

  it('leaving the trip page drops "Xem" from a toast that outlives it; "Hoàn tác" stays', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    const { unmount } = render(<TripPage id={trip.id} />);
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: 'Mũ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    expect(useToast.getState().toast?.action?.label).toBe('Xem');
    unmount();
    expect(useToast.getState().toast?.action).toBeUndefined();
    expect(useToast.getState().toast?.undo).toBeTruthy();
  });

  it('duplicate confirm: focus starts on Hủy; closing with X keeps the text (no onCancel)', async () => {
    const onCancel = vi.fn();
    function Probe() {
      const { guard, dialog } = useDuplicateConfirm();
      return (
        <>
          <button onClick={() => guard(true, 'Ô dù', () => {}, onCancel)}>go</button>
          {dialog}
        </>
      );
    }
    render(<Probe />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Hủy'));
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('button', { name: 'Thêm nữa' })).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe('speed dial — review UI-6 round 6', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
  const openDial = () => {
    fireEvent.click(document.querySelector<HTMLElement>('[data-fab]')!);
    return screen.getByRole('menu');
  };
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 80)));
  const stored = () => useTrips.getState().trips[0]!;

  it('phone map pane, same day: Xem scrolls to the card only once the list is showing', async () => {
    // jsdom has no layout: treat a `hidden` ancestor as display:none for offsetParent
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.closest('.hidden') ? null : document.body;
    });
    const scrolledVisible: boolean[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolledVisible.push(!this.closest('.hidden'));
    }) as never;
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const panes = screen.getByRole('group', { name: 'Lịch trình hoặc bản đồ' });
    fireEvent.click(within(panes).getByRole('button', { name: /Bản đồ/ }));
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động|Hoạt động/), {
      target: { value: 'Kỳ Co' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ })); // the viewed day
    scrolledVisible.length = 0;
    act(() => {
      useToast.getState().toast?.action?.onClick();
    });
    // waitFor runs outside act, so the pane switch renders while the poll is still going
    await waitFor(() => expect(scrolledVisible.at(-1)).toBe(true));
  });

  it('"+ Hoạt động" from Lịch trình defaults to the day on screen; elsewhere to today/day 1', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const add = async (title: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động|Hoạt động/), {
        target: { value: title },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ }));
    };
    const dayOf = (title: string) =>
      stored().days.findIndex((d) => d.activities.some((a) => a.title === title));
    fireEvent.click(screen.getAllByRole('tab')[3]!);
    await add('Eo Gió');
    expect(dayOf('Eo Gió')).toBe(3);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Hôm nay' }));
    await add('Bãi Xép');
    expect(dayOf('Bãi Xép')).toBe(0); // future trip: day 1, as before
  });

  it('a vanished day leaves the trip untouched (no updatedAt bump / no-op push)', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động|Hoạt động/), {
      target: { value: 'Ghềnh Ráng' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Ngày/), {
      target: { value: trip.days[2]!.id },
    });
    const real = useTrips.getState().updateTrip;
    let afterPull: Trip | undefined;
    act(() =>
      useTrips.setState({
        updateTrip: (id, fn) => {
          useTrips.setState((st) => ({
            trips: st.trips.map((t) =>
              t.id === id ? { ...t, days: t.days.filter((d) => d.id !== trip.days[2]!.id) } : t,
            ),
          }));
          afterPull = useTrips.getState().trips[0];
          return real(id, fn);
        },
      }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ }));
    act(() => useTrips.setState({ updateTrip: real }));
    expect(stored()).toBe(afterPull);
    expect(useToast.getState().toast?.message).toContain('Không thêm được');
  });

  it('"+ Chuẩn bị" dialog: the item field takes focus (data-autofocus, keyboard on phones)', async () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    const field = document.getElementById('cld-text')!;
    expect(field.hasAttribute('data-autofocus')).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(field));
  });

  it('Hủy on a duplicate: the emptied field gets the caret back; booking shows no red error', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    // booking
    const addBooking = async (title: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Đặt chỗ/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Thêm đặt chỗ' });
      fireEvent.change(within(dialog).getByLabelText(/^Tên/), { target: { value: title } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
      return dialog;
    };
    await addBooking('Vé tàu');
    const form = await addBooking('Vé tàu');
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Đã có đặt chỗ trùng tên' })).getByRole(
        'button',
        { name: 'Hủy' },
      ),
    );
    await tick();
    expect(within(form).queryByText('Nhập tên đặt chỗ.')).toBeNull();
    expect(document.activeElement?.id).toBe('bk-title');
    fireEvent.click(within(form).getByRole('button', { name: 'Đóng' }));

    // checklist dialog
    const addItem = async (name: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
      fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: name } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    };
    await addItem('Ô dù');
    await addItem('Ô dù');
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Đã có món trùng tên' })).getByRole(
        'button',
        { name: 'Hủy' },
      ),
    );
    await tick();
    expect(document.activeElement?.id).toBe('cld-text');
  });

  it('Hủy on a duplicate activity puts the caret back in the emptied title', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const add = async (title: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(within(dialog).getByLabelText(/Tên hoạt động|Hoạt động/), {
        target: { value: title },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /^Thêm/ }));
    };
    await add('Eo Gió');
    await add('Eo Gió');
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Đã có hoạt động trùng tên' })).getByRole(
        'button',
        { name: 'Hủy' },
      ),
    );
    await tick();
    expect(document.activeElement?.id).toBe('act-title');
  });
});

describe('speed dial — review UI-6 round 7', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
  const openDial = () => {
    fireEvent.click(document.querySelector<HTMLElement>('[data-fab]')!);
    return screen.getByRole('menu');
  };
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 20)));
  const stored = () => useTrips.getState().trips[0]!;
  const dupConfirm = (name: string) => screen.findByRole('dialog', { name });

  it('docked bar: after "Thêm nữa" the caret returns to the item field — deferred past the modal', async () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    const bar = await screen.findByTestId('checklist-add-bar');
    const field = within(bar).getByLabelText('Món cần mang') as HTMLInputElement;
    const type = (name: string) => {
      fireEvent.change(field, { target: { value: name } });
      fireEvent.click(within(bar).getByRole('button', { name: 'Thêm món' }));
    };
    type('Áo khoác');
    type('Áo khoác');
    const confirm = await dupConfirm('Đã có món trùng tên');
    const focus = vi.spyOn(field, 'focus');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Thêm nữa' }));
    // the page is inert behind the modal at this point in a real browser
    expect(focus).not.toHaveBeenCalled();
    await tick();
    expect(document.activeElement).toBe(field);
  });

  it('Escape / X on the duplicate confirm hands focus back to the form field it came from', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const add = async (title: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Hoạt động/ }));
      const dialog = await screen.findByRole('dialog');
      const input = within(dialog).getByLabelText(/Tên hoạt động/) as HTMLInputElement;
      fireEvent.change(input, { target: { value: title } });
      input.focus(); // Enter in the title field
      fireEvent.submit(input.closest('form')!);
      return input;
    };
    await add('Eo Gió');
    const input = await add('Eo Gió');
    const confirm = await dupConfirm('Đã có hoạt động trùng tên');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Đóng' }));
    await tick();
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('Eo Gió'); // X keeps the text (round 5)
  });

  it('the same item in ANOTHER group is not a duplicate (group + text identity)', async () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    const bar = await screen.findByTestId('checklist-add-bar');
    const type = (name: string, group: string) => {
      fireEvent.change(within(bar).getByLabelText('Nhóm'), { target: { value: group } });
      fireEvent.change(within(bar).getByLabelText('Món cần mang'), { target: { value: name } });
      fireEvent.click(within(bar).getByRole('button', { name: 'Thêm món' }));
    };
    type('Kem chống nắng', 'Bố');
    type('Kem chống nắng', 'Con');
    expect(screen.queryByRole('dialog', { name: 'Đã có món trùng tên' })).toBeNull();
    expect(stored().checklist).toHaveLength(2);
    type('kem  chống nắng', 'Con'); // same group, name case/space variants: still guards
    expect(await dupConfirm('Đã có món trùng tên')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));

    // the dial's dialog applies the same rule
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), {
      target: { value: 'Kem chống nắng' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Nhóm/), { target: { value: 'Mẹ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    expect(screen.queryByRole('dialog', { name: 'Đã có món trùng tên' })).toBeNull();
    expect(stored().checklist).toHaveLength(3);
  });

  it('a cap filled by a sync pull while the form was open says why nothing was added', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const real = useTrips.getState().updateTrip;
    const fillOnSave = (patch: (t: Trip) => Partial<Trip>) =>
      act(() =>
        useTrips.setState({
          updateTrip: (id, fn) => {
            useTrips.setState((st) => ({
              trips: st.trips.map((t) => (t.id === id ? { ...t, ...patch(t) } : t)),
            }));
            return real(id, fn);
          },
        }),
      );

    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Đặt chỗ/ }));
    const bk = await screen.findByRole('dialog', { name: 'Thêm đặt chỗ' });
    fireEvent.change(within(bk).getByLabelText(/^Tên/), { target: { value: 'Vé tàu' } });
    fillOnSave(() => ({
      bookings: Array.from({ length: LIMITS.bookings }, (_, i) => ({
        id: `p${i}`,
        type: 'other' as const,
        title: `Từ máy khác ${i}`,
        start: '2000-01-01T08:00',
      })),
    }));
    fireEvent.click(within(bk).getByRole('button', { name: 'Thêm' }));
    expect(useToast.getState().toast?.message).toContain('Đã đủ số đặt chỗ tối đa');
    act(() => useTrips.setState({ updateTrip: real }));

    useToast.setState({ toast: null });
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const ck = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(ck).getByLabelText(/Món cần mang/), { target: { value: 'Mũ' } });
    fillOnSave(() => ({
      checklist: Array.from({ length: LIMITS.checklist }, (_, i) => ({
        id: `c${i}`,
        text: `Món ${i}`,
        checked: false,
      })),
    }));
    fireEvent.click(within(ck).getByRole('button', { name: 'Thêm món' }));
    expect(useToast.getState().toast?.message).toContain('Đã đủ số món tối đa');
    act(() => useTrips.setState({ updateTrip: real }));
  });

  it('the duplicate confirm names what is being added (activity / booking, not "món")', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const addBooking = async (title: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Đặt chỗ/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Thêm đặt chỗ' });
      fireEvent.change(within(dialog).getByLabelText(/^Tên/), { target: { value: title } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    };
    await addBooking('Vé tàu');
    await addBooking('Vé tàu');
    const confirm = await dupConfirm('Đã có đặt chỗ trùng tên');
    expect(confirm.textContent).toContain('đã có trong danh sách đặt chỗ');
  });

  it('the reveal flash fades back to the element’s own background (no transparent end stop)', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const kf = css.slice(css.indexOf('@keyframes reveal-flash'), css.indexOf('.reveal-flash {'));
    expect(kf).toContain('var(--color-brand-100)');
    expect(kf).not.toContain('transparent');
  });

  it('Xem still scrolls and flashes where matchMedia is missing', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: 'Mũ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    const mm = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      act(() => {
        useToast.getState().toast?.action?.onClick();
      });
      const item = stored().checklist[0]!;
      await waitFor(() =>
        expect(
          document
            .querySelector(`[data-reveal-id="${item.id}"]`)
            ?.classList.contains('reveal-flash'),
        ).toBe(true),
      );
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        value: mm,
        configurable: true,
        writable: true,
      });
    }
  });
});

describe('speed dial — review UI-6 round 8', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
  const fab = () => document.querySelector<HTMLElement>('[data-fab]')!;
  const openDial = () => {
    fireEvent.click(fab());
    return screen.getByRole('menu');
  };
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 20)));
  const stored = () => useTrips.getState().trips[0]!;

  it('a quick-add form unmounted while open hands focus back to + (save, cancel alike)', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    // save
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    let dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: 'Mũ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    await tick();
    expect(document.activeElement).toBe(fab());
    // X
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Đặt chỗ/ }));
    dialog = await screen.findByRole('dialog', { name: 'Thêm đặt chỗ' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await tick();
    expect(document.activeElement).toBe(fab());
  });

  it('"Thêm nữa" on a form’s duplicate confirm: focus lands on +, not <body>', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(<TripPage id={trip.id} />);
    const add = async (name: string) => {
      fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
      fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: name } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    };
    await add('Ô dù');
    await add('Ô dù');
    const confirm = await screen.findByRole('dialog', { name: 'Đã có món trùng tên' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Thêm nữa' }));
    await tick();
    expect(stored().checklist).toHaveLength(2);
    expect(document.activeElement).toBe(fab());
  });

  it('Xem keeps the toast and its "Hoàn tác" — only the Xem button goes', async () => {
    const trip = seed();
    useToast.setState({ toast: null });
    render(
      <>
        <TripPage id={trip.id} />
        <Toaster />
      </>,
    );
    fireEvent.click(within(nav()).getByRole('button', { name: 'Hôm nay' }));
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), { target: { value: 'Mũ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    const toast = await screen.findByRole('button', { name: 'Hoàn tác' });
    fireEvent.click(screen.getByRole('button', { name: 'Xem' }));
    expect(screen.queryByRole('button', { name: 'Xem' })).toBeNull();
    expect(toast.isConnected).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(stored().checklist).toHaveLength(0);
  });

  it('groups compare like the list groups them: "quần áo" is not "Quần áo"', async () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Chuẩn bị' }));
    const bar = await screen.findByTestId('checklist-add-bar');
    const type = (name: string, group: string) => {
      fireEvent.change(within(bar).getByLabelText('Nhóm'), { target: { value: group } });
      fireEvent.change(within(bar).getByLabelText('Món cần mang'), { target: { value: name } });
      fireEvent.click(within(bar).getByRole('button', { name: 'Thêm món' }));
    };
    type('Áo khoác', 'Quần áo');
    type('Áo khoác', 'quần áo');
    expect(screen.queryByRole('dialog', { name: 'Đã có món trùng tên' })).toBeNull();
    expect(stored().checklist).toHaveLength(2);
    // the dial's dialog follows the same rule
    fireEvent.click(within(openDial()).getByRole('menuitem', { name: /Chuẩn bị/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm món đồ' });
    fireEvent.change(within(dialog).getByLabelText(/Món cần mang/), {
      target: { value: 'Áo khoác' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Nhóm/), { target: { value: 'QUẦN ÁO' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm món' }));
    expect(screen.queryByRole('dialog', { name: 'Đã có món trùng tên' })).toBeNull();
    expect(stored().checklist).toHaveLength(3);
  });

  it('a decomposed (NFD) stored name still matches what a phone keyboard types (NFC)', () => {
    expect(normName('Áo khoác'.normalize('NFD'))).toBe(normName('áo khoác'.normalize('NFC')));
  });
});

describe('F9 · menu does not start a drag; delete flows through the menu', () => {
  it('opening the ⋯ menu leaves the drag handle untouched and delete fires from the menu', () => {
    const onDelete = vi.fn();
    render(
      <ActivityCard
        activity={act_({ id: 'a', title: 'Eo Gió' })}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
        onDelete={onDelete}
      />,
    );
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    // No dnd listeners on the menu trigger: it must not carry the handle's attributes.
    expect(trigger.getAttribute('aria-roledescription')).toBeNull();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Xóa Eo Gió' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    // Menu closed after the action.
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
  });

  it('Tab out of the ⋯ menu closes it; focus moving inside keeps it open', () => {
    render(
      <>
        <ActivityCard
          activity={act_({
            id: 'a',
            title: 'Eo Gió',
            place: { name: 'Eo Gió', lat: 13.9, lng: 109.3 },
          })}
          index={0}
          dayIndex={0}
          selected={false}
          onSelect={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
        />
        <button type="button">Sau thẻ</button>
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    const [first, second] = screen.getAllByRole('menuitem') as [HTMLElement, HTMLElement];
    expect(document.activeElement).toBe(first);
    // Moving between items (and back to the trigger) stays inside the root → still open.
    fireEvent.focusOut(first, { relatedTarget: second });
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0);
    // Leaving for a window switch (relatedTarget null) does not close it either.
    fireEvent.focusOut(first, { relatedTarget: null });
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0);
    // Tabbing on to the next control outside the card's menu closes it.
    fireEvent.focusOut(first, { relatedTarget: screen.getByRole('button', { name: 'Sau thẻ' }) });
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
  });
});

describe('review fixes UI-3', () => {
  it('a skipped stop keeps a marker, outlined + struck (not a full day colour like planned)', () => {
    const el = markerElement(2, 'skipped', { dayIndex: 0, title: 'Kỳ Co', statusLabel: 'Bỏ qua' });
    expect(el.firstElementChild!.className).toContain('mk-skipped');
    const css = readFileSync('src/index.css', 'utf8');
    const rule = /\.mk-skipped\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/background:\s*#fff/);
    expect(rule).toMatch(/text-decoration:\s*line-through/);
    expect(rule).not.toMatch(/opacity/);
    // Day colour carries over to ring + number, after .mk-day-N so it wins the cascade.
    for (let n = 1; n <= 4; n++) {
      const dayRule = css.match(new RegExp(String.raw`\.mk-skipped\.mk-day-${n}\s*\{([^}]*)\}`));
      expect(dayRule?.[1], `day ${n}`).toContain(`color: var(--color-day-${n})`);
      expect(css.indexOf(`.mk-skipped.mk-day-${n}`)).toBeGreaterThan(css.indexOf(`.mk-day-${n} {`));
    }
  });

  it('the edge fade re-measures when days are added (the strip box itself does not resize)', () => {
    const trip = seed();
    const { container, rerender } = render(
      <DayTabs days={trip.days.slice(0, 3)} current={0} today="" onSelect={() => {}} />,
    );
    const el = container.querySelector('[role="tablist"]') as HTMLElement;
    expect(el.className).not.toMatch(/mask-[lxr]-from/);
    // More days → wider content, same strip width; no scroll/resize event fires.
    Object.defineProperty(el, 'scrollLeft', { value: 0, configurable: true });
    Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });
    Object.defineProperty(el, 'scrollWidth', { value: 600, configurable: true });
    rerender(<DayTabs days={trip.days} current={0} today="" onSelect={() => {}} />);
    expect(el.className).toContain('mask-r-from-88%');
  });

  it('table view delete hands focus to the next row’s Xóa, not "Thêm hoạt động"', () => {
    vi.useFakeTimers();
    const base = seed();
    const dayId = base.days[0]!.id;
    let trip = addActivity(base, dayId, { title: 'Ghềnh Ráng', category: 'sight' });
    trip = addActivity(trip, dayId, { title: 'Eo Gió', category: 'sight' });
    useTrips.setState({ trips: [trip] });
    const [first, second] = trip.days[0]!.activities as [Activity, Activity];
    // Desktop: CSS hides the card list (lg:hidden) in table view — mirror that here.
    const proto = HTMLElement.prototype;
    const had = Object.getOwnPropertyDescriptor(proto, 'checkVisibility');
    Object.defineProperty(proto, 'checkVisibility', {
      configurable: true,
      value(this: HTMLElement) {
        return !this.closest('[class~="lg:hidden"]');
      },
    });
    try {
      render(<TripPage id={trip.id} />);
      fireEvent.click(screen.getByRole('button', { name: 'Bảng' }));
      const del = document.querySelector<HTMLElement>(`[data-delete-for="${first.id}"]`)!;
      fireEvent.click(del);
      vi.runAllTimers();
      expect(document.activeElement?.getAttribute('data-delete-for')).toBe(second.id);
    } finally {
      if (had) Object.defineProperty(proto, 'checkVisibility', had);
      else Reflect.deleteProperty(proto, 'checkVisibility');
      vi.useRealTimers();
    }
  });
});

describe('review fixes UI-3 (round 2)', () => {
  const card = (over: Partial<Activity> = {}) =>
    render(
      <ActivityCard
        activity={act_({ id: 'a', title: 'Eo Gió', ...over })}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );

  it('opening the ⋯ menu focuses without scrolling the page, so the scroll-close never fires', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    card({ place: { name: 'Eo Gió', lat: 13.9, lng: 109.3 } });
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    // A page scroll that does happen still closes it (spec UI-3).
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0);
    fireEvent.scroll(document);
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
  });

  it('a card near the bottom of the screen opens its menu upwards', () => {
    const at = (top: number) =>
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        top,
        bottom: top + 36,
      } as DOMRect);
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    at(700);
    card();
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu').className).toContain('bottom-full');
    fireEvent.click(trigger); // close
    vi.restoreAllMocks();
    at(100);
    fireEvent.click(trigger);
    expect(screen.getByRole('menu').className).toContain('top-full');
  });

  it('an end time without a start keeps its dash ("–10:00"), a full range does not', () => {
    card({ endTime: '10:00' });
    expect(screen.getByText('–10:00')).toBeTruthy();
    cleanup();
    card({ startTime: '08:00', endTime: '10:00' });
    expect(screen.getByText('08:00')).toBeTruthy();
    expect(screen.getByText('10:00')).toBeTruthy();
  });

  it('the map legend explains day colour + glyphs, not the old status colours', () => {
    const base = seed();
    const trip = addActivity(base, base.days[1]!.id, {
      title: 'Kỳ Co',
      category: 'sight',
      place: { name: 'Kỳ Co', lat: 13.6, lng: 109.3 },
    });
    useTrips.setState({ trips: [trip] });
    render(<TripPage id={trip.id} />);
    fireEvent.click(screen.getAllByRole('tab')[1]!);
    expect(screen.getByText('Màu ngày 2')).toBeTruthy();
    const dot = screen.getByText('Màu ngày 2').firstElementChild!;
    expect(dot.className).toContain('bg-(--color-day-2)');
    expect(document.querySelector('.bg-sage-600')).toBeNull(); // old "done" colour
  });

  it('the edge fade re-measures when a TAB changes width (strip box and day count unchanged)', () => {
    const observed: Element[] = [];
    let fire = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          fire = cb;
        }
        observe(el: Element) {
          observed.push(el);
        }
        disconnect() {}
        unobserve() {}
      },
    );
    try {
      const { days } = seed();
      const { container } = render(
        <DayTabs days={days} current={0} today="" onSelect={() => {}} />,
      );
      const el = container.querySelector('[role="tablist"]') as HTMLElement;
      for (const tab of screen.getAllByRole('tab')) expect(observed).toContain(tab);
      Object.defineProperty(el, 'scrollLeft', { value: 0, configurable: true });
      Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });
      Object.defineProperty(el, 'scrollWidth', { value: 600, configurable: true });
      act(() => fire());
      expect(el.className).toContain('mask-r-from-88%');
      // " · Trống" disappears → content now fits: the fade must go.
      Object.defineProperty(el, 'scrollWidth', { value: 200, configurable: true });
      act(() => fire());
      expect(el.className).not.toMatch(/mask-[lxr]-from/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('review fixes UI-3 (round 3)', () => {
  const card = (over: Partial<Activity> = {}) =>
    render(
      <ActivityCard
        activity={act_({
          id: 'a',
          title: 'Eo Gió',
          place: { name: 'Eo Gió', lat: 13.9, lng: 109.3 },
          link: 'https://example.com/eo-gio',
          ...over,
        })}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        onLogExpense={() => {}}
      />,
    );

  it('the activity menu is named after its activity', () => {
    card();
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    expect(screen.getByRole('menu', { name: 'Thao tác với “Eo Gió”' })).toBeTruthy();
  });

  it('ArrowUp from the trigger (menu still open) goes to the last item', () => {
    card();
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    fireEvent.click(trigger);
    const items = screen.getAllByRole('menuitem');
    trigger.focus();
    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items.at(-1));
  });

  it('Space activates a link menuitem (Google Maps / Link), like Enter', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    card();
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    const maps = screen.getByRole('menuitem', { name: 'Google Maps' });
    maps.focus();
    const ev = createEvent.keyDown(document, { key: ' ' });
    fireEvent(document, ev);
    expect(click).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true); // no page scroll
    // Space on a BUTTON item is left to the browser (no double activation).
    click.mockClear();
    screen.getAllByRole('menuitem')[0]!.focus();
    fireEvent.keyDown(document, { key: ' ' });
    expect(click).not.toHaveBeenCalled();
  });

  it('a day whose placed stops are all skipped still shows the map and its legend', () => {
    stubMatchMedia(true); // desktop: map pane rendered next to the list
    const base = seed();
    const trip = addActivity(base, base.days[0]!.id, {
      title: 'Kỳ Co',
      category: 'sight',
      status: 'skipped',
      place: { name: 'Kỳ Co', lat: 13.6, lng: 109.3 },
    });
    useTrips.setState({ trips: [trip] });
    render(<TripPage id={trip.id} />);
    expect(screen.queryByTestId('map-empty')).toBeNull();
    expect(screen.getByText('Màu ngày 1')).toBeTruthy();
  });

  it('Home on the first day / End on the last does not re-select the same day', () => {
    const onSelect = vi.fn();
    const { days } = seed();
    render(<DayTabs days={days} current={0} today="" onSelect={onSelect} />);
    const list = screen.getByRole('tablist');
    fireEvent.keyDown(list, { key: 'Home' });
    expect(onSelect).not.toHaveBeenCalled();
    cleanup();
    render(<DayTabs days={days} current={5} today="" onSelect={onSelect} />);
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' });
    expect(onSelect).not.toHaveBeenCalled();
    cleanup();
    render(<DayTabs days={days.slice(0, 1)} current={0} today="" onSelect={onSelect} />);
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('clicking the current day tab keeps the selected activity', () => {
    const base = seed();
    const trip = addActivity(base, base.days[0]!.id, { title: 'Eo Gió', category: 'sight' });
    useTrips.setState({ trips: [trip] });
    const id = trip.days[0]!.activities[0]!.id;
    render(<TripPage id={trip.id} />);
    const selected = () => document.querySelector(`#card-${CSS.escape(id)} .ring-brand-300`);
    fireEvent.click(document.querySelector(`#card-${CSS.escape(id)} .cursor-pointer`)!);
    expect(selected()).toBeTruthy();
    fireEvent.click(screen.getAllByRole('tab')[0]!);
    expect(selected()).toBeTruthy();
  });
});

describe('review fixes UI-3 (round 4)', () => {
  const card = (props: Partial<Parameters<typeof ActivityCard>[0]> = {}) =>
    render(
      <ActivityCard
        activity={act_({
          id: 'a',
          title: 'Eo Gió',
          place: { name: 'Eo Gió', lat: 13.9, lng: 109.3 },
        })}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        onLogExpense={() => {}}
        {...props}
      />,
    );

  it('"Sửa" / "Chi phí" from the menu leave focus on ⋯ before the dialog opens', () => {
    for (const name of ['Sửa', 'Chi phí']) {
      let focusedAtCall: Element | null = null;
      const fn = vi.fn(() => (focusedAtCall = document.activeElement));
      card({ onEdit: fn, onLogExpense: fn });
      const trigger = screen.getByRole('button', { name: /Thao tác với/ });
      fireEvent.click(trigger);
      fireEvent.click(screen.getByRole('menuitem', { name }));
      expect(fn, name).toHaveBeenCalledTimes(1);
      expect(focusedAtCall, name).toBe(trigger);
      cleanup();
    }
  });

  it('low screen: the menu is capped to the room on its side and arrows scroll only the menu', () => {
    Object.defineProperty(window, 'innerHeight', { value: 400, configurable: true });
    card();
    const trigger = screen.getByRole('button', { name: /Thao tác với/ });
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
      top: 170,
      bottom: 206,
    } as DOMRect);
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu');
    // Landscape phone: neither side holds 5 rows → cap below the smallest step.
    expect(menu.className).toMatch(/max-h-(24|32)\b/);
    expect(menu.className).toContain('overflow-y-auto');
    // ArrowDown to an item below the menu's visible box: focus without page scroll and the
    // MENU scrolls to reveal it.
    Object.defineProperty(menu, 'scrollHeight', { value: 220, configurable: true });
    Object.defineProperty(menu, 'clientHeight', { value: 96, configurable: true });
    vi.spyOn(menu, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 96 } as DOMRect);
    const items = screen.getAllByRole('menuitem');
    const lastItem = items.at(-1)!;
    vi.spyOn(lastItem, 'getBoundingClientRect').mockReturnValue({
      top: 176,
      bottom: 220,
    } as DOMRect);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    fireEvent.keyDown(document, { key: 'End' });
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    expect(menu.scrollTop).toBe(124);
  });

  it('the active tab keeps its day dot visible (white halo on the aqua fill)', () => {
    const { days } = seed();
    render(<DayTabs days={days} current={0} today="" onSelect={() => {}} />);
    const [active, other] = screen.getAllByRole('tab') as [HTMLElement, HTMLElement];
    const dot = (t: HTMLElement) =>
      t.querySelector(
        `.${CSS.escape('bg-(--color-day-1)')}, .${CSS.escape('bg-(--color-day-2)')}`,
      )!;
    expect(dot(active).className).toContain('ring-white');
    expect(dot(other).className).not.toContain('ring-white');
  });

  it('a click on the shown (clamped) day overwrites a stale day index', async () => {
    const base = seed(); // 6 days
    render(<TripPage id={base.id} />);
    const tabs = () => screen.getAllByRole('tab');
    const selectedDay = () => tabs().findIndex((t) => t.getAttribute('aria-selected') === 'true');
    fireEvent.click(tabs()[4]!); // Ngày 5
    expect(selectedDay()).toBe(4);
    const short = { ...base, days: base.days.slice(0, 3), endDate: base.days[2]!.date };
    await act(async () => useTrips.setState({ trips: [short] }));
    expect(selectedDay()).toBe(2); // shown clamped to Ngày 3
    fireEvent.click(tabs()[2]!);
    await act(async () => useTrips.setState({ trips: [base] }));
    expect(selectedDay()).toBe(2); // stays on Ngày 3 — no jump back to Ngày 5
  });

  it('the rail starts at the first dot and ends at the last one', () => {
    const base = seed();
    const dayId = base.days[0]!.id;
    let trip = addActivity(base, dayId, { title: 'Một', category: 'sight' });
    trip = addActivity(trip, dayId, { title: 'Hai', category: 'sight', note: 'x'.repeat(400) });
    useTrips.setState({ trips: [trip] });
    render(<TripPage id={trip.id} />);
    const [a, b] = trip.days[0]!.activities as [Activity, Activity];
    const rail = (id: string) => document.querySelector(`#card-${CSS.escape(id)} [data-rail]`);
    expect(rail(a.id)).toBeTruthy(); // first card: segment down to the next dot
    expect(rail(b.id)).toBeNull(); // last card: nothing below its dot, however tall
    expect(document.querySelector('.left-\\[67px\\]')).toBeNull(); // no list-wide rail
  });

  it('the phone map summary names drawn skipped stops (no "0/0" while markers show)', () => {
    const base = seed();
    const dayId = base.days[0]!.id;
    let trip = addActivity(base, dayId, {
      title: 'Kỳ Co',
      category: 'sight',
      status: 'skipped',
      place: { name: 'Kỳ Co', lat: 13.6, lng: 109.3 },
    });
    trip = addActivity(trip, dayId, {
      title: 'Tháp Đôi',
      category: 'sight',
      status: 'skipped',
      place: { name: 'Tháp Đôi', lat: 13.79, lng: 109.21 },
    });
    useTrips.setState({ trips: [trip] });
    render(<TripPage id={trip.id} />);
    expect(screen.getByTestId('map-summary').textContent).toContain('2 bỏ qua');
    expect(
      screen.getByRole('button', { name: 'Xem bản đồ: 0/0 điểm trên bản đồ, 2 điểm bỏ qua' }),
    ).toBeTruthy();
  });
});

describe('review UI-4 (itinerary)', () => {
  it('the active day tab uses dark ink on the light aqua fill (no brand-100/200 text, no white today dot)', () => {
    const { days } = seed();
    render(<DayTabs days={days} current={0} today={days[0]!.date} onSelect={() => {}} />);
    const active = screen.getAllByRole('tab')[0]!;
    const html = active.innerHTML;
    expect(active.className).toContain('bg-brand-400');
    expect(html).not.toMatch(/text-brand-100|text-brand-200/);
    expect(html).toContain('text-brand-900');
    const todayDot = active.querySelector('.h-2.w-2')!;
    expect(todayDot.className).toContain('bg-brand-900');
    expect(todayDot.className).not.toContain('bg-white');
  });

  it('the empty active tab says "Trống" in readable ink', () => {
    const { days } = seed();
    render(<DayTabs days={days} current={0} today="" onSelect={() => {}} />);
    const trong = within(screen.getAllByRole('tab')[0]!).getByText(/Trống/);
    expect(trong.className).toContain('text-brand-800');
  });

  it('"Xóa" in the activity ⋯ menu is red without hover, like every other danger item', () => {
    render(
      <ActivityCard
        activity={act_({ id: 'a', title: 'Eo Gió' })}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    expect(screen.getByRole('menuitem', { name: 'Xóa Eo Gió' }).className).toContain(
      'text-red-600',
    );
  });
});

describe('review UI-4 round 2 (itinerary)', () => {
  /** Fake the strip geometry (jsdom has no layout) and fire a scroll to re-measure. */
  const geometry = (el: HTMLElement, g: { left: number; client: number; width: number }) => {
    Object.defineProperty(el, 'scrollLeft', { value: g.left, configurable: true });
    Object.defineProperty(el, 'clientWidth', { value: g.client, configurable: true });
    Object.defineProperty(el, 'scrollWidth', { value: g.width, configurable: true });
    act(() => {
      fireEvent.scroll(el);
    });
  };

  it('a focused scroll arrow that reaches its end hands focus to the arrow back, not <body>', () => {
    const { days } = seed();
    const { container } = render(<DayTabs days={days} current={0} today="" onSelect={() => {}} />);
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    geometry(strip, { left: 300, client: 300, width: 1000 });
    const next = screen.getByRole('button', { name: 'Cuộn tới các ngày sau' });
    next.focus();
    geometry(strip, { left: 700, client: 300, width: 1000 }); // end reached
    expect(screen.queryByRole('button', { name: 'Cuộn tới các ngày sau' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Cuộn về các ngày trước' }),
    );
  });

  it('no arrow left at all: focus goes to the selected tab', () => {
    const { days } = seed();
    const { container } = render(<DayTabs days={days} current={2} today="" onSelect={() => {}} />);
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    geometry(strip, { left: 0, client: 300, width: 1000 });
    screen.getByRole('button', { name: 'Cuộn tới các ngày sau' }).focus();
    geometry(strip, { left: 0, client: 1000, width: 1000 }); // strip got wide enough
    expect(document.activeElement).toBe(screen.getAllByRole('tab')[2]);
  });

  it('an arrow that loses focus normally is not re-focused when it later disappears', () => {
    const { days } = seed();
    const { container } = render(<DayTabs days={days} current={0} today="" onSelect={() => {}} />);
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    geometry(strip, { left: 300, client: 300, width: 1000 });
    screen.getByRole('button', { name: 'Cuộn tới các ngày sau' }).focus();
    const tab = screen.getAllByRole('tab')[0]!;
    tab.focus();
    geometry(strip, { left: 700, client: 300, width: 1000 });
    expect(document.activeElement).toBe(tab);
  });

  it('a new set of tabs with the SAME day count is observed for resizes too', () => {
    const observed: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(el: Element) {
          observed.push(el);
        }
        disconnect() {}
        unobserve() {}
      },
    );
    try {
      const a = createTrip({ name: 'A', startDate: '2099-01-01', endDate: '2099-01-03' });
      const b = createTrip({ name: 'B', startDate: '2099-02-01', endDate: '2099-02-03' });
      const { rerender } = render(
        <DayTabs days={a.days} current={0} today="" onSelect={() => {}} />,
      );
      rerender(<DayTabs days={b.days} current={0} today="" onSelect={() => {}} />);
      for (const tab of screen.getAllByRole('tab')) expect(observed).toContain(tab);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("an inactive tab's today dot is brand-700 (≥ 3:1 on white), not the pale brand-500", () => {
    const { days } = seed();
    render(<DayTabs days={days} current={0} today={days[2]!.date} onSelect={() => {}} />);
    const dot = screen.getAllByRole('tab')[2]!.querySelector('.h-2.w-2')!;
    expect(dot.className).toContain('bg-brand-700');
  });

  it('the selected card stands out: brand-700 border + brand-300 ring', () => {
    render(
      <ActivityCard
        activity={act_({ id: 'a', title: 'Eo Gió' })}
        index={0}
        dayIndex={0}
        selected
        onSelect={() => {}}
        onEdit={() => {}}
      />,
    );
    const box = document.querySelector('.cursor-pointer')!;
    expect(box.className).toContain('border-brand-700');
    expect(box.className).toContain('ring-brand-300');
  });
});
