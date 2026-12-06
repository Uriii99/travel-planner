// @vitest-environment jsdom
/**
 * GĐ 6 UI-2: the "Tiếp theo" card (order, countdown, thumb actions, undo toast, short-link
 * directions, day-done line) and the itinerary touches (day tabs, grip target, collapsed
 * notes, "Chi phí" from a card, map summary, points without coordinates, empty day).
 */
import { DndContext } from '@dnd-kit/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, todayInVietnam } from '../../lib/dates';
import { directionsUrl } from '../../lib/maps';
import { firstOfNextDay, formatCountdown, pickNext, todayOrder } from '../../lib/todayLogic';
import { useAuth } from '../../store/auth';
import { dismissToast, useToast } from '../../store/toast';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Activity, Trip } from '../../types/trip';
import { ActivityCard } from '../itinerary/ActivityCard';
import { DayTabs } from '../itinerary/DayTabs';
import { TripPage } from '../itinerary/TripPage';
import { TodayView } from './TodayView';

const act_ = (over: Partial<Activity> & { id: string; title: string }): Activity => ({
  category: 'sight',
  status: 'planned',
  ...over,
});
const PLACE = { name: 'Bánh xèo Bà Hai', lat: 13.77, lng: 109.22 };
const SHORT = 'https://maps.app.goo.gl/AbC123';

afterEach(() => {
  cleanup();
  dismissToast();
  vi.useRealTimers();
});

describe('today logic', () => {
  const acts = [
    act_({ id: 'u', title: 'Chợ', category: 'shopping' }), // untimed
    act_({ id: 'late', title: 'Cà phê', startTime: '06:00', endTime: '06:30' }),
    act_({ id: 'b', title: 'Bánh xèo', startTime: '08:00' }),
    act_({ id: 'd', title: 'Ăn tối', startTime: '18:00', status: 'done' }),
  ];

  it('orders timed first by start, untimed after', () => {
    expect(todayOrder(acts).map((i) => acts[i]!.id)).toEqual(['late', 'b', 'd', 'u']);
  });

  it('picks now > next timed > untimed > overdue, with a countdown', () => {
    expect(pickNext(acts, 7 * 60 + 35)).toEqual({ index: 2, kind: 'next', minutesUntil: 25 });
    expect(pickNext(acts, 8 * 60 + 10)).toEqual({ index: 2, kind: 'now' });
    expect(pickNext(acts, 12 * 60)).toEqual({ index: 0, kind: 'anytime' });
    const noUntimed = acts.slice(1);
    expect(pickNext(noUntimed, 12 * 60)).toEqual({ index: 0, kind: 'late' });
    expect(pickNext([acts[3]!], 12 * 60)).toBeNull();
  });

  it('countdown text and next day lookup', () => {
    expect(formatCountdown(25)).toBe('còn 25 phút');
    expect(formatCountdown(120)).toBe('còn 2 giờ');
    expect(formatCountdown(125)).toBe('còn 2 giờ 5 phút');
    const days = [
      { date: '2026-08-08', activities: [] },
      { date: '2026-08-09', activities: [] },
      {
        date: '2026-08-10',
        activities: [
          act_({ id: 'x', title: 'Tắm biển' }),
          act_({ id: 'y', title: 'Ăn sáng', startTime: '07:30' }),
        ],
      },
    ];
    expect(firstOfNextDay(days, '2026-08-09')?.activity?.title).toBe('Ăn sáng');
    expect(firstOfNextDay(days, '2026-08-10')).toBeNull();
  });
});

describe('"Hôm nay" — Tiếp theo card', () => {
  let trip: Trip;
  const onLogExpense = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-08-09T07:35:00+07:00'));
    trip = createTrip({ name: 'Quy Nhơn', startDate: '2026-08-08', endDate: '2026-08-10' });
    trip.days[1]!.activities = [
      act_({ id: 'e', title: 'Eo Gió', link: SHORT }),
      act_({ id: 'b', title: 'Bánh xèo', category: 'food', startTime: '08:00', place: PLACE }),
      act_({ id: 'd', title: 'Ăn tối', startTime: '18:00', status: 'done' }),
    ];
    trip.days[2]!.activities = [act_({ id: 'n', title: 'Ăn sáng', startTime: '07:30' })];
    useTrips.setState({ trips: [trip] });
    onLogExpense.mockReset();
  });

  const view = () =>
    render(
      <TodayView
        trip={useTrips.getState().trips[0]!}
        onLogExpense={onLogExpense}
        onOpenExpenses={() => {}}
      />,
    );
  const hero = () => within(screen.getByRole('region', { name: 'Hoạt động tiếp theo' }));

  it('shows the next timed activity with a countdown and thumb-zone actions', () => {
    view();
    const h = hero();
    expect(h.getByText('Bánh xèo')).toBeDefined();
    expect(h.getByText('(còn 25 phút)')).toBeDefined();
    expect(h.getByRole('link', { name: /Chỉ đường/ }).getAttribute('href')).toBe(
      directionsUrl(PLACE),
    );
    expect(h.getByRole('button', { name: /Đã đi/ }).className).toContain('min-h-12');
    // Review UI-4: "Đã đi" (changes data) must not look like "Chỉ đường" (opens a link).
    const doneCls = h.getByRole('button', { name: /Đã đi/ }).className;
    expect(doneCls).toContain('bg-sage-600');
    expect(doneCls).not.toBe(h.getByRole('link', { name: /Chỉ đường/ }).className);
    fireEvent.click(h.getByRole('button', { name: /Ghi chi phí/ }));
    expect(onLogExpense).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    // The rest of the day is listed in time order, untimed last.
    expect(screen.getByRole('heading', { name: 'Còn lại hôm nay (1)' })).toBeDefined();
  });

  it('F8 — one button order (Chỉ đường → Đã đi → Bỏ qua) and exactly one primary', () => {
    view();
    const h = hero();
    const row = h.getByRole('button', { name: /Đã đi/ }).parentElement!;
    const labels = [...row.children].map((el) => el.textContent?.trim());
    expect(labels[0]).toContain('Chỉ đường');
    expect(labels[1]).toContain('Đã đi');
    expect(labels[2]).toContain('Bỏ qua');
    // One primary only: "Đã đi" is the solid fill; "Chỉ đường" and "Bỏ qua" are outlines —
    // two filled buttons competing was the F8 finding.
    const directions = h.getByRole('link', { name: /Chỉ đường/ });
    expect(directions.className).toContain('border-brand-700');
    expect(directions.className).not.toContain('bg-brand-400');
    expect(h.getByRole('button', { name: /Đã đi/ }).className).toContain('bg-sage-600');
    expect(h.getByRole('button', { name: /Đã đi/ }).className).toContain('flex-1');
  });

  it('F18 — action labels cannot wrap to two lines at 360 px', () => {
    view();
    const h = hero();
    for (const el of [
      h.getByRole('link', { name: /Chỉ đường/ }),
      h.getByRole('button', { name: /Đã đi/ }),
      h.getByRole('button', { name: /Bỏ qua/ }),
    ]) {
      expect(el.className).toContain('whitespace-nowrap');
    }
  });

  it('F23 — the time chip is neutral, never the category colour', () => {
    view();
    // The listed cards carry plain time chips: slate, not the category chip palette.
    const chips = screen
      .getAllByText(/\d{2}:\d{2}|Trong ngày/)
      .filter((el) => el.className.includes('rounded-chip'));
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) {
      expect(chip.className).toContain('bg-slate-100');
      expect(chip.className).not.toMatch(/bg-(sky|orange|violet|emerald|pink)-/);
    }
  });

  it('the list cards use the same button order and hierarchy as the hero', () => {
    view();
    // The remaining planned activity in "Còn lại hôm nay": Chỉ đường first when present,
    // Đã đi flex-1 solid, Bỏ qua last — the F8 consistency contract across both rows.
    const doneBtns = screen.getAllByRole('button', { name: /^Đã đi$/ });
    const listBtn = doneBtns.find((b) => b.className.includes('min-h-11'))!;
    expect(listBtn.className).toContain('bg-sage-600');
    expect(listBtn.className).toContain('flex-1');
    const row = listBtn.parentElement!;
    const labels = [...row.children].map((el) => el.textContent?.trim());
    expect(labels.indexOf(labels.find((l) => l?.includes('Bỏ qua'))!)).toBe(labels.length - 1);
  });

  it('"Đã đi" is instant with an undo toast when nothing earlier is pending', () => {
    // Eo Gió sits before Bánh xèo in the day's own order — settle it first, or the
    // out-of-order guard (review round 3) intercepts the tick with its quick prompt.
    useTrips.getState().updateTrip(trip.id, (t) => ({
      ...t,
      days: t.days.map((d, i) =>
        i === 1
          ? {
              ...d,
              activities: d.activities.map((a) =>
                a.id === 'e' ? { ...a, status: 'done' as const } : a,
              ),
            }
          : d,
      ),
    }));
    view();
    fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
    const status = () => useTrips.getState().trips[0]!.days[1]!.activities[1]!.status;
    expect(status()).toBe('done');
    const toast = useToast.getState().toast!;
    expect(toast.message).toBe('Đã đi: Bánh xèo');
    act(() => {
      toast.undo!(); // returns updateTrip's promise — must not leak into act()
    });
    expect(status()).toBe('planned');
  });

  describe('out-of-order guard (review round 3)', () => {
    beforeEach(() => {
      stubDialog();
      // jsdom may already carry a (broken) dialog implementation — force the working stubs.
      HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
      HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
        this.removeAttribute('open');
      };
      // "Earlier" means earlier on THIS screen and timed (review UI-5): give Eo Gió an
      // overdue slot before Bánh xèo (08:00). Overdue, so the hero still shows Bánh xèo.
      setDay((list) =>
        list.map((x) => (x.id === 'e' ? { ...x, startTime: '06:00', endTime: '06:30' } : x)),
      );
    });
    const setDay = (fn: (list: Activity[]) => Activity[]) =>
      useTrips.getState().updateTrip(trip.id, (t) => ({
        ...t,
        days: t.days.map((d, i) => (i === 1 ? { ...d, activities: fn(d.activities) } : d)),
      }));
    const actsNow = () => useTrips.getState().trips[0]!.days[1]!.activities;
    const byId = (id: string) => actsNow().find((a) => a.id === id)!;

    it('review UI-5: "earlier" follows the time order on screen, not the raw list order', () => {
      // Tonight's stop sits FIRST in the list (drag-reorder); this morning's is the hero.
      setDay((list) => [
        act_({ id: 'night', title: 'Chợ đêm', startTime: '19:00' }),
        ...list.filter((x) => x.id !== 'e'),
      ]);
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ })); // Bánh xèo 08:00
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(byId('b').status).toBe('done');
      expect(byId('night').status).toBe('planned'); // tonight is never swept up
    });

    it('review UI-5: an untimed entry before it in the list never triggers the prompt', () => {
      setDay((list) =>
        list.map((x) => (x.id === 'e' ? { ...x, startTime: undefined, endTime: undefined } : x)),
      );
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(byId('b').status).toBe('done');
      expect(byId('e').status).toBe('planned');
    });

    it('review UI-5: ticking an untimed entry ("trong ngày") never asks about timed ones', () => {
      setDay((list) => [...list, act_({ id: 'u', title: 'Mua quà' })]);
      view();
      const card = screen.getByText('Mua quà').closest('section')!;
      fireEvent.click(within(card).getByRole('button', { name: /^Đã đi$/ }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(byId('u').status).toBe('done');
      expect(byId('e').status).toBe('planned');
    });

    it('review UI-5 r2: parallel options at the SAME time are not "earlier" than each other', () => {
      setDay((list) =>
        list.map((x) => (x.id === 'e' ? { ...x, startTime: '08:00', endTime: undefined } : x)),
      );
      view();
      const card = screen.getByText('Eo Gió').closest('section')!;
      fireEvent.click(within(card).getByRole('button', { name: /^Đã đi$/ }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(byId('e').status).toBe('done');
      expect(byId('b').status).toBe('planned');
    });

    it('review UI-5 r2: the dialog closes untouched when its entry is settled elsewhere', () => {
      const r = view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ })); // Bánh xèo
      expect(screen.getByRole('dialog')).toBeDefined();
      act(() => {
        setDay((list) => list.map((x) => (x.id === 'b' ? { ...x, status: 'skipped' } : x)));
      });
      // TodayView takes the trip as a prop: hand it the store's new state (the page does).
      r.rerender(
        <TodayView
          trip={useTrips.getState().trips[0]!}
          onLogExpense={onLogExpense}
          onOpenExpenses={() => {}}
        />,
      );
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(byId('b').status).toBe('skipped'); // the other device's choice stands
      expect(byId('e').status).toBe('planned');
    });

    it('review UI-5 r2: the dialog closes when nothing earlier is left pending', () => {
      const r = view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
      act(() => {
        setDay((list) => list.map((x) => (x.id === 'e' ? { ...x, status: 'done' } : x)));
      });
      // TodayView takes the trip as a prop: hand it the store's new state (the page does).
      r.rerender(
        <TodayView
          trip={useTrips.getState().trips[0]!}
          onLogExpense={onLogExpense}
          onOpenExpenses={() => {}}
        />,
      );
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(byId('b').status).toBe('planned'); // nothing applied behind the user's back
    });

    it('review UI-5 r2: undo of a batch keeps a later change to one of its entries', () => {
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
      fireEvent.click(screen.getByRole('button', { name: /Trước đó cũng đã đi hết/ }));
      const undo = useToast.getState().toast!.undo!;
      act(() => {
        setDay((list) => list.map((x) => (x.id === 'e' ? { ...x, status: 'skipped' } : x)));
      });
      act(() => {
        undo();
      });
      expect(byId('b').status).toBe('planned'); // still as the batch left it → restored
      expect(byId('e').status).toBe('skipped'); // changed since → kept
    });

    it('review UI-5: the dialog focuses the SAFE choice — a stray Enter changes one entry only', () => {
      view();
      fireEvent.click(hero().getByRole('button', { name: /Bỏ qua/ }));
      const only = screen.getByRole('button', { name: /Chỉ đánh dấu hoạt động này/ });
      expect(only.hasAttribute('data-autofocus')).toBe(true);
      expect(document.activeElement).toBe(only);
      expect(
        screen
          .getByRole('button', { name: /Trước đó cũng đã đi hết/ })
          .hasAttribute('data-autofocus'),
      ).toBe(false);
    });

    it('ticking with earlier planned entries opens the prompt and changes nothing yet', () => {
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ })); // Bánh xèo, pos 3 of 4
      expect(screen.getByRole('dialog')).toBeDefined();
      expect(screen.getByText(/hoạt động trước đó trong hôm/)).toBeDefined();
      expect(byId('b').status).toBe('planned'); // nothing applied until a choice is made
      expect(byId('e').status).toBe('planned');
    });

    it('"Trước đó cũng đã đi hết" settles the whole prefix in one undoable step', () => {
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
      fireEvent.click(screen.getByRole('button', { name: /Trước đó cũng đã đi hết/ }));
      expect(byId('e').status).toBe('done');
      expect(byId('b').status).toBe('done');
      expect(useToast.getState().toast!.message).toContain('(+1 trước đó)');
      act(() => {
        useToast.getState().toast!.undo!();
      });
      expect(byId('e').status).toBe('planned'); // undo restores EVERY affected entry
      expect(byId('b').status).toBe('planned');
    });

    it('"Trước đó bỏ qua hết" marks the prefix skipped, the target still done', () => {
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
      fireEvent.click(screen.getByRole('button', { name: /Trước đó bỏ qua hết/ }));
      expect(byId('e').status).toBe('skipped');
      expect(byId('b').status).toBe('done');
    });

    it('"Chỉ đánh dấu hoạt động này" keeps out-of-order ticks possible (reality wins)', () => {
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
      fireEvent.click(screen.getByRole('button', { name: /Chỉ đánh dấu hoạt động này/ }));
      expect(byId('b').status).toBe('done');
      expect(byId('e').status).toBe('planned'); // the earlier entry stays untouched
    });

    it('closing the dialog without choosing changes nothing', () => {
      view();
      fireEvent.click(hero().getByRole('button', { name: /Đã đi/ }));
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(byId('b').status).toBe('planned');
    });
  });

  it('an untimed activity with only a short maps link: "Trong ngày" + directions open the link', () => {
    useTrips.getState().updateTrip(trip.id, (t) => ({
      ...t,
      days: t.days.map((d, i) =>
        i === 1
          ? {
              ...d,
              activities: d.activities.map((a) =>
                a.id === 'b' ? { ...a, status: 'done' as const } : a,
              ),
            }
          : d,
      ),
    }));
    view();
    const h = hero();
    expect(h.getByText('Eo Gió')).toBeDefined();
    expect(h.getAllByText('Trong ngày').length).toBeGreaterThan(0);
    expect(h.getByRole('link', { name: /Chỉ đường/ }).getAttribute('href')).toBe(SHORT);
  });

  it('day done: one quiet line with tomorrow and today’s spend', () => {
    useTrips.getState().updateTrip(trip.id, (t) => ({
      ...t,
      days: t.days.map((d, i) =>
        i === 1
          ? { ...d, activities: d.activities.map((a) => ({ ...a, status: 'done' as const })) }
          : d,
      ),
    }));
    view();
    expect(screen.queryByRole('region', { name: 'Hoạt động tiếp theo' })).toBeNull();
    const line = screen.getByRole('status');
    expect(line.textContent).toContain('Xong ngày 2');
    expect(line.textContent).toContain('ngày mai bắt đầu 07:30 Ăn sáng');
    expect(line.textContent).toContain('Đã chi hôm nay 0');
    expect(screen.getByRole('button', { name: /Đã xong \(3\)/ })).toBeDefined();
  });
});

describe('itinerary', () => {
  it('day tabs: dot for today, "Trống" for empty days', () => {
    const t = todayInVietnam();
    const trip = createTrip({ name: 'X', startDate: t, endDate: addDays(t, 1) });
    trip.days[1]!.activities = [act_({ id: 'a', title: 'A' })];
    render(
      <DndContext>
        <DayTabs days={trip.days} current={0} today={t} onSelect={() => {}} />
      </DndContext>,
    );
    const [first, second] = screen.getAllByRole('tab');
    expect(first!.textContent).toContain('Hôm nay');
    expect(first!.textContent).toContain('Trống');
    expect(first!.querySelector('.rounded-full')).not.toBeNull();
    expect(second!.textContent).toContain('1 HĐ');
  });

  it('card: 44 px grip, note collapsed until "Xem thêm", "Chi phí" opens the expense form', () => {
    const onLogExpense = vi.fn();
    render(
      <ActivityCard
        activity={act_({ id: 'a', title: 'Eo Gió', note: 'Dòng 1\nDòng 2', journal: 'Gió mạnh' })}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
        onLogExpense={onLogExpense}
      />,
    );
    expect(screen.getByRole('button', { name: 'Kéo Eo Gió' }).className).toContain('h-11 w-11');
    expect(screen.queryByText(/Gió mạnh/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Xem thêm/ }));
    expect(screen.getByText(/Gió mạnh/)).toBeDefined();
    // F9: "Chi phí" lives in the ⋯ menu now — one tap to open, one to choose.
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chi phí' }));
    expect(onLogExpense).toHaveBeenCalledTimes(1);
  });

  describe('trip page (plan tab)', () => {
    let trip: Trip;
    beforeEach(() => {
      // Phone layout (not lg) so the map stays unloaded; <dialog> API for the forms.
      stubMatchMedia(false);
      stubDialog();
      const t = todayInVietnam();
      trip = createTrip({ name: 'Phú Yên', startDate: addDays(t, 5), endDate: addDays(t, 6) });
      trip.days[0]!.activities = [
        act_({ id: 'p', title: 'Gành Đá Đĩa', place: PLACE }),
        act_({ id: 'n', title: 'Quán ốc', link: SHORT }),
      ];
      useTrips.setState({ trips: [trip], hydrated: true });
      useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
    });

    it('map summary line and the list of points without coordinates', () => {
      render(<TripPage id={trip.id} />);
      expect(screen.getByRole('button', { name: /1\/2 điểm trên bản đồ/ })).toBeDefined();
      expect(screen.getByText('1 điểm chưa có trên bản đồ')).toBeDefined();
      expect(screen.getByRole('link', { name: 'Mở link' }).getAttribute('href')).toBe(SHORT);
      fireEvent.click(screen.getByRole('button', { name: 'Tìm tọa độ' }));
      expect(screen.getByRole('dialog')).toBeDefined(); // activity form with place search
    });

    it('a day with no point on the map shows a hint card instead of a map', () => {
      trip.days[0]!.activities = [act_({ id: 'n', title: 'Quán ốc', link: SHORT })];
      useTrips.setState({ trips: [trip] });
      render(<TripPage id={trip.id} />);
      expect(screen.getByTestId('map-empty').textContent).toContain('Chưa có điểm nào trên bản đồ');
      cleanup();
      trip.days[0]!.activities = [act_({ id: 'p', title: 'Gành Đá Đĩa', place: PLACE })];
      useTrips.setState({ trips: [trip] });
      render(<TripPage id={trip.id} />);
      expect(screen.queryByTestId('map-empty')).toBeNull();
    });

    it('skipped activities count neither as on the map nor as missing coordinates', () => {
      // …but a skipped stop WITH a place is still drawn (outlined marker), so the summary
      // names it separately (review UI-3) instead of hiding it from the count.
      trip.days[0]!.activities.push(
        act_({ id: 's1', title: 'Bỏ qua có tọa độ', place: PLACE, status: 'skipped' }),
        act_({ id: 's2', title: 'Bỏ qua chưa tọa độ', status: 'skipped' }),
      );
      useTrips.setState({ trips: [trip] });
      render(<TripPage id={trip.id} />);
      expect(
        screen.getByRole('button', {
          name: 'Xem bản đồ: 1/2 điểm trên bản đồ, 1 chưa có tọa độ, 1 điểm bỏ qua',
        }),
      ).toBeDefined();
      expect(screen.getByText('1 điểm chưa có trên bản đồ')).toBeDefined();
      expect(screen.getAllByRole('button', { name: 'Tìm tọa độ' })).toHaveLength(1);
    });

    it('"Chi phí" on a card opens "Ghi chi tiêu" linked to that activity', () => {
      render(<TripPage id={trip.id} />);
      const card = document.getElementById('card-p')!;
      fireEvent.click(within(card).getByRole('button', { name: /Thao tác với/ }));
      fireEvent.click(within(card).getByRole('menuitem', { name: 'Chi phí' }));
      expect(screen.getByRole('dialog', { name: 'Ghi chi tiêu' })).toBeDefined();
    });

    it('an empty day offers "Thêm hoạt động" and "Nhập vào ngày này"', () => {
      render(<TripPage id={trip.id} />);
      fireEvent.click(screen.getAllByRole('tab')[1]!);
      expect(screen.getByText('Chưa có hoạt động nào trong ngày này')).toBeDefined();
      // Exactly one INLINE offer (empty card vs below-list dedupe); the speed dial's +
      // floats too, as it does on every tab — one dial, never a duplicate labelled button.
      expect(screen.getAllByRole('button', { name: /Thêm hoạt động/ })).toHaveLength(1);
      expect(document.querySelectorAll('[data-fab]')).toHaveLength(1);
      expect(screen.getByRole('button', { name: /Nhập vào ngày này/ })).toBeDefined();
    });
  });
});

describe('"Hôm nay" before the trip (UI polish)', () => {
  it('upcoming bookings use the app date style; untimed first-day list has no "—" column', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T09:00:00+07:00'));
    const base = createTrip({ name: 'Đà Lạt', startDate: '2026-12-11', endDate: '2026-12-13' });
    const trip: Trip = {
      ...base,
      bookings: [
        { id: 'b1', type: 'hotel', title: 'Khách sạn đồi thông', start: '2026-12-11T08:00' },
      ],
      days: base.days.map((d, i) =>
        i === 0
          ? {
              ...d,
              activities: [
                act_({ id: 'a1', title: 'Ăn sáng' }),
                act_({ id: 'a2', title: 'Đồi chè' }),
              ],
            }
          : d,
      ),
    };
    render(<TodayView trip={trip} onLogExpense={() => {}} onOpenExpenses={() => {}} />);
    expect(screen.getByText(/Thứ 6 11\/12 · 08:00/)).toBeDefined();
    expect(screen.queryByText(/2026-12-11/)).toBeNull();
    expect(screen.queryByText('—')).toBeNull();
    expect(screen.getByText('1.')).toBeDefined();
  });
});

describe('"Xóa" right on an activity card (undo instead of a confirm)', () => {
  beforeEach(() => {
    stubMatchMedia(false);
    stubDialog();
    useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
  });

  it('deletes at once; "Hoàn tác" puts it back in place with its expense re-linked', async () => {
    const t = todayInVietnam();
    const trip = createTrip({ name: 'Huế', startDate: addDays(t, 5), endDate: addDays(t, 6) });
    trip.days[0]!.activities = [
      act_({ id: 'a', title: 'Đại Nội' }),
      act_({ id: 'b', title: 'Bún bò' }),
      act_({ id: 'c', title: 'Sông Hương' }),
    ];
    trip.expenses = [
      {
        id: 'e1',
        amount: 50_000,
        category: 'food',
        paymentMethod: 'cash',
        date: trip.days[0]!.date,
        activityId: 'b',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripPage id={trip.id} />);
    const titles = () => useTrips.getState().trips[0]!.days[0]!.activities.map((a) => a.title);

    // F9: delete lives in the ⋯ menu — open the card's menu, then choose "Xóa Bún bò".
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với .Bún bò/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Xóa Bún bò' }));
    expect(titles()).toEqual(['Đại Nội', 'Sông Hương']);
    // Keyboard focus goes to the next activity's ⋯ trigger (the delete lives in the
    // menu now — F9), not back to <body> (review PR #38).
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: /Thao tác với .Sông Hương/ }),
      ),
    );
    expect(useTrips.getState().trips[0]!.expenses[0]!.activityId).toBeUndefined();
    expect(useToast.getState().toast?.message).toBe('Đã xóa “Bún bò”');

    act(() => useToast.getState().toast!.undo!());
    expect(titles()).toEqual(['Đại Nội', 'Bún bò', 'Sông Hương']);
    expect(useTrips.getState().trips[0]!.expenses[0]!.activityId).toBe('b');
  });
});
