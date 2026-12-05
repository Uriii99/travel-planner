// @vitest-environment jsdom
/**
 * GĐ 8 UI-4 "Danh sách kế hoạch": F7 whole-card link (1a), day-progress bars (1b),
 * today's route strip (1c) on the ongoing card.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../store/auth';
import { addActivity, createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog } from '../../test/jsdom';
import { addDays, todayInVietnam } from '../../lib/dates';
import type { Activity, Trip } from '../../types/trip';
import { TripsPage } from './TripsPage';

vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

const today = todayInVietnam();

/** An ongoing trip where today is day `todayIdx` (0-based) of `total` days. */
function ongoingTrip(name: string, total: number, todayIdx: number): Trip {
  return createTrip({
    name,
    startDate: addDays(today, -todayIdx),
    endDate: addDays(today, total - todayIdx - 1),
  });
}

function withActivities(trip: Trip, statuses: Activity['status'][], dayPos = 0): Trip {
  let t = trip;
  const dayId = t.days[dayPos]!.id;
  statuses.forEach((status, i) => {
    t = addActivity(t, dayId, {
      title: `Hoạt động ${i + 1}`,
      category: 'sight',
      status,
      startTime: `0${i}:30`.slice(-5),
    });
  });
  return t;
}

beforeEach(() => {
  stubDialog();
  useAuth.setState({ user: { id: 'u1', username: 'an' } } as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('F7 — the ongoing card is ONE link (1a)', () => {
  beforeEach(() => {
    useTrips.setState({
      trips: [withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done', 'planned'])],
      hydrated: true,
    } as never);
  });

  it('exactly one link per card, named "trip — ngày N trên M", no interactive descendants', () => {
    render(<TripsPage />);
    const ongoing = screen.getByRole('region', { name: 'Đang đi' });
    const links = within(ongoing).getAllByRole('link');
    expect(links).toHaveLength(1);
    const link = links[0]!;
    expect(link.getAttribute('aria-label')).toBe('Đà Lạt — ngày 2 trên 3');
    // No nested interactive element inside the link — "Xem lịch hôm nay" is a plain span.
    expect(within(link).queryByRole('link')).toBeNull();
    expect(within(link).queryByRole('button')).toBeNull();
    expect(within(link).getByText(/Xem lịch hôm nay/).tagName).toBe('SPAN');
  });

  it('the ⋯ trigger is a sibling outside the link; card content stays inside it', () => {
    render(<TripsPage />);
    const trigger = screen.getByRole('button', { name: 'Thao tác với “Đà Lạt”' });
    const link = screen.getByRole('link', { name: 'Đà Lạt — ngày 2 trên 3' });
    expect(link.contains(trigger)).toBe(false);
    // …and the card text really is inside the link (it covers the card).
    expect(link.textContent).toContain('Ngày 2/3');
    expect(link.textContent).toContain('Đã chi');
  });

  it('focus order inside the card: link first, then ⋯', () => {
    render(<TripsPage />);
    const cardRoot = screen
      .getByRole('link', { name: 'Đà Lạt — ngày 2 trên 3' })
      .closest('div.relative')!;
    const focusables = [...cardRoot.querySelectorAll('a, button')];
    expect(focusables[0]!.tagName).toBe('A');
    expect(focusables[1]!.getAttribute('aria-label')).toBe('Thao tác với “Đà Lạt”');
  });

  it('the whole-card link shows a focus ring around the card', () => {
    render(<TripsPage />);
    const link = screen.getByRole('link', { name: 'Đà Lạt — ngày 2 trên 3' });
    expect(link.className).toContain('focus-visible:ring-2');
    expect(link.className).toContain('rounded-card');
  });
});

describe('trip-progress bar (1b) — synced with the strip status language', () => {
  it('one segment per day, painted by actual completion: settled days teal, empty/unsettled pale', () => {
    let trip = ongoingTrip('Đà Lạt', 4, 1);
    trip = withActivities(trip, ['done', 'skipped'], 0); // day 1: fully settled
    trip = withActivities(trip, ['done', 'planned'], 1); // day 2 (today): half settled
    // days 3-4: no activities at all — free days are pale, there is nothing to complete
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    render(<TripsPage />);
    const bar = screen.getByRole('img', { name: 'Ngày 2 trên 4' });
    const segs = [...bar.querySelectorAll(':scope > span')];
    expect(segs).toHaveLength(4);
    const fill = (el: Element) => el.querySelector('span')?.style.width ?? null;
    expect(fill(segs[0]!)).toBe('100%'); // fully settled → solid teal
    expect(fill(segs[1]!)).toBe('50%'); // half settled → proportional fill
    expect(fill(segs[2]!)).toBeNull(); // free day → pale, no fill
    expect(fill(segs[3]!)).toBeNull();
    for (const el of segs) expect(el.className).toContain('bg-slate-200'); // pale track base
    expect(segs[0]!.querySelector('span')!.className).toContain('bg-brand-700');
  });

  it('no ring or accent anywhere — the fill is the only signal, teal keeps one meaning', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done', 'planned'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    render(<TripsPage />);
    const segs = [
      ...screen.getByRole('img', { name: 'Ngày 2 trên 3' }).querySelectorAll(':scope > span'),
    ];
    // Owner decision (review round 4): the amber ring was visual noise — "Ngày N/M" and the
    // fill already say where today is, so today is just another completion-painted segment.
    for (const el of segs) expect(el.className).not.toContain('ring-2');
    expect(segs[1]!.querySelector('span')!.className).toContain('bg-brand-700');
    expect(segs[1]!.querySelector('span')!.className).not.toContain('bg-accent');
  });

  it('counts done AND skipped as settled — both mean the day was handled', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['skipped', 'skipped'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    render(<TripsPage />);
    const segs = [
      ...screen.getByRole('img', { name: 'Ngày 2 trên 3' }).querySelectorAll(':scope > span'),
    ];
    expect(segs[1]!.querySelector('span')!.style.width).toBe('100%');
  });

  it('a 60-day trip still fits: long trips switch to the 1 px gap, one segment per day', () => {
    useTrips.setState({ trips: [ongoingTrip('Xuyên Á', 60, 0)], hydrated: true } as never);
    render(<TripsPage />);
    const bar = screen.getByRole('img', { name: 'Ngày 1 trên 60' });
    expect(bar.className).toContain('gap-px');
    expect(bar.querySelectorAll(':scope > span')).toHaveLength(60);
  });

  it('short trips keep the roomier gap-1', () => {
    useTrips.setState({ trips: [ongoingTrip('Đà Lạt', 4, 1)], hydrated: true } as never);
    render(<TripsPage />);
    expect(screen.getByRole('img', { name: 'Ngày 2 trên 4' }).className).toContain('gap-1');
  });
});

describe("today's route strip (1c)", () => {
  it('order follows the day; done = teal ✓, skipped = outlined + struck, next = amber', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done', 'skipped', 'planned'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    const strip = container.querySelector('[aria-hidden="true"].mt-3')!;
    expect(strip).toBeTruthy();
    const stops = [...strip.querySelectorAll('.rounded-full')];
    expect(stops).toHaveLength(3);
    expect(stops[0]!.querySelector('svg')).toBeTruthy(); // ✓ for done
    expect(stops[0]!.className).toContain('bg-brand-700'); // done: solid teal (status language)
    expect(stops[1]!.className).toContain('bg-white'); // skipped: outlined disc, not faded
    expect(stops[1]!.className).toContain('border-slate-400');
    expect(stops[1]!.querySelector('.line-through')).toBeTruthy();
    expect(stops[2]!.textContent).toBe('3');
    expect(stops[2]!.className).toContain('bg-accent-400'); // the next stop: single warm accent
  });

  it('the next planned stop carries an extra ring (not colour alone)', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done', 'planned', 'planned'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    const stops = [...container.querySelectorAll('[aria-hidden="true"].mt-3 .rounded-full')];
    expect(stops[1]!.className).toContain('ring-accent-500'); // first planned = next
    expect(stops[2]!.className).not.toContain('ring-accent-500');
  });

  it('busy days window around the next stop: at most 9 dots + "+N", never a fixed prefix', () => {
    // 15 activities; the first 9 are done — the next stop (position 10) sits OUTSIDE a
    // fixed 9-dot prefix, so only windowing around it keeps it visible.
    const statuses: Activity['status'][] = [
      ...Array<Activity['status']>(9).fill('done'),
      ...Array<Activity['status']>(6).fill('planned'),
    ];
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), statuses, 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    const strip = container.querySelector('[aria-hidden="true"].mt-3')!;
    const stops = [...strip.querySelectorAll('.rounded-full')];
    expect(stops).toHaveLength(9);
    expect(strip.textContent).toContain('+6');
    // The window centres just before the next stop (position 6) — it must be visible.
    const ringed = stops.filter((s) => s.className.includes('ring-accent-500'));
    expect(ringed).toHaveLength(1);
    // Upcoming stops after it recede: pale fill, dark number — not the heavy uniform slate.
    const upcoming = stops.filter(
      (s) =>
        !s.className.includes('ring-accent-500') &&
        !s.querySelector('svg') &&
        !s.className.includes('bg-white'),
    );
    expect(upcoming.length).toBeGreaterThan(0);
    for (const u of upcoming) {
      expect(u.className).toContain('bg-slate-200');
      expect(u.className).toContain('text-slate-600');
    }
  });

  it('no strip at all on an activity-free day', () => {
    useTrips.setState({ trips: [ongoingTrip('Đà Lạt', 3, 1)], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    expect(container.querySelector('[aria-hidden="true"].mt-3')).toBeNull();
  });

  it('no day colours in the strip on ANY day — the neutral revision is hue-independent', () => {
    const trip = withActivities(ongoingTrip('Xuyên Việt', 8, 5), ['done', 'planned'], 5);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    const strip = container.querySelector('[aria-hidden="true"].mt-3')!;
    expect(strip.innerHTML).not.toContain('color-day');
  });
});

describe('⋃ menu on the ongoing card', () => {
  it('opens without navigating; Esc returns focus to the trigger', () => {
    useTrips.setState({ trips: [ongoingTrip('Đà Lạt', 3, 1)], hydrated: true } as never);
    render(<TripsPage />);
    const trigger = screen.getByRole('button', { name: 'Thao tác với “Đà Lạt”' });
    fireEvent.click(trigger);
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0);
    expect(window.location.pathname).not.toContain('/trip/');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
  });
});

describe('strip text summary — đã đi / chưa đi / bỏ qua in words', () => {
  it('counts every activity of the day (not only the visible window) in three states', () => {
    const statuses: Activity['status'][] = [
      'done',
      'done',
      'skipped',
      'planned',
      'planned',
      'planned',
    ];
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), statuses, 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    render(<TripsPage />);
    const card = screen.getByRole('link', { name: 'Đà Lạt — ngày 2 trên 3' });
    expect(card.textContent).toContain('Đã đi 2');
    expect(card.textContent).toContain('Chưa đi 3');
    expect(card.textContent).toContain('Bỏ qua 1');
  });

  it('the legend is exactly three states — đã đi / chưa đi / bỏ qua — never a "Tiếp theo" entry', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done', 'planned', 'planned'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    render(<TripsPage />);
    // Owner decision (round 4): three states only, as originally approved — the amber dot
    // is already explained by the "Tiếp theo …" text line beneath the strip. The next stop
    // counts inside "Chưa đi".
    expect(screen.queryByText('Tiếp theo', { selector: 'span' })).toBeNull();
    const left = screen.getByText(/Chưa đi 2/);
    expect(left.querySelector('.bg-slate-200')!.className).toContain('border-slate-400');
  });

  it('no summary on an activity-free day', () => {
    useTrips.setState({ trips: [ongoingTrip('Đà Lạt', 3, 1)], hydrated: true } as never);
    render(<TripsPage />);
    expect(screen.queryByText(/Đã đi \d/)).toBeNull();
    expect(screen.queryByText(/Bỏ qua \d/)).toBeNull();
  });
});

describe('review UI-4 (trips list)', () => {
  it('the "+N" overflow chips keep clear of the neighbouring dots (review round 2)', () => {
    const statuses = Array.from({ length: 15 }, (_, i) => (i < 3 ? 'done' : 'planned'));
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), statuses, 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    const before = container.querySelector('[data-strip-more="before"]');
    if (before) expect(before.className).toContain('mr-2.5');
    const after = container.querySelector('[data-strip-more="after"]');
    if (after) expect(after.className).toContain('ml-2.5');
    expect(before ?? after).toBeTruthy(); // 15 activities always overflow the 9-dot window
  });

  it('the card link still announces the next stop and the amount spent (aria-describedby)', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done', 'planned'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    render(<TripsPage />);
    const link = screen.getByRole('link', { name: 'Đà Lạt — ngày 2 trên 3' });
    const ids = link.getAttribute('aria-describedby')!.split(' ');
    expect(ids).toHaveLength(2);
    const text = ids.map((id) => document.getElementById(id)!.textContent).join(' ');
    expect(text).toContain('Tiếp theo');
    expect(text).toContain('Hoạt động 2');
    expect(text).toContain('Đã chi');
  });

  it('no next stop left: the description says so', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    render(<TripsPage />);
    const link = screen.getByRole('link', { name: 'Đà Lạt — ngày 2 trên 3' });
    const first = link.getAttribute('aria-describedby')!.split(' ')[0]!;
    expect(document.getElementById(first)!.textContent).toBe('Không còn hoạt động nào hôm nay');
  });

  const strip = (statuses: Activity['status'][]) => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), statuses, 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    const el = container.querySelector('[aria-hidden="true"].mt-3')!;
    return {
      before: el.querySelector('[data-strip-more="before"]')?.textContent ?? null,
      after: el.querySelector('[data-strip-more="after"]')?.textContent ?? null,
      first: el.querySelector('.rounded-full')!,
      last: [...el.querySelectorAll('.rounded-full')].at(-1)!,
    };
  };
  const D = (n: number) => Array<Activity['status']>(n).fill('done');
  const P = (n: number) => Array<Activity['status']>(n).fill('planned');

  it('14 stops, next is #10: the hidden stops are all BEHIND → "+5" before #6, nothing after', () => {
    const s = strip([...D(9), ...P(5)]);
    expect(s.before).toBe('+5');
    expect(s.after).toBeNull();
    expect(s.first.textContent).toBe(''); // #6 is done → ✓ (no number)
    expect(s.last.textContent).toBe('14');
  });

  it('early in a busy day: hidden stops are all AHEAD → "+N" after the last dot only', () => {
    const s = strip([...D(1), ...P(13)]);
    expect(s.before).toBeNull();
    expect(s.after).toBe('+5');
    expect(s.last.textContent).toBe('9');
  });

  it('mid-day on a very busy day: stops hidden on both sides get their own counts', () => {
    const s = strip([...D(10), ...P(10)]); // next = #11 → window #9–#17
    expect(s.before).toBe('+8');
    expect(s.after).toBe('+3');
  });
});

describe('review UI-5 (strip key)', () => {
  it('the amber next-stop dot is explained by the same amber dot on the "Tiếp theo" line', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done', 'planned', 'planned'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    const strip = container.querySelector('[aria-hidden="true"].mt-3')!;
    expect(strip.querySelector('.bg-accent-400')).toBeTruthy(); // amber in the strip…
    const line = screen.getByText(/^Tiếp theo/, { selector: 'p' });
    const key = line.querySelector('[data-next-key]')!;
    expect(key.className).toContain('bg-accent-400'); // …and its key on the words
    expect(key.getAttribute('aria-hidden')).toBe('true');
    // The legend itself stays at three states (owner decision, 138a037).
    expect(screen.queryByText('Tiếp theo', { selector: 'span' })).toBeNull();
  });

  it('no key dot when nothing is left today', () => {
    const trip = withActivities(ongoingTrip('Đà Lạt', 3, 1), ['done'], 1);
    useTrips.setState({ trips: [trip], hydrated: true } as never);
    const { container } = render(<TripsPage />);
    expect(container.querySelector('[data-next-key]')).toBeNull();
  });
});

describe('review UI-5 round 2 (card order + today bar)', () => {
  /** Day 2 of a 3-day trip with the given activities, in this LIST order. */
  const tripWith = (acts: Partial<Activity>[]) => {
    let t = ongoingTrip('Đà Lạt', 3, 1);
    const dayId = t.days[1]!.id;
    for (const a of acts)
      t = addActivity(t, dayId, { title: 'x', category: 'sight', status: 'planned', ...a });
    useTrips.setState({ trips: [t], hydrated: true } as never);
    return t;
  };
  const stripDots = (c: HTMLElement) => [
    ...c.querySelector('[aria-hidden="true"].mt-3')!.querySelectorAll('.rounded-full'),
  ];

  it('after a drag-reorder the card reads the day in time order, like Hôm nay', () => {
    // List order: tonight first, this morning second.
    tripWith([
      { title: 'Chợ đêm', startTime: '18:00' },
      { title: 'Ăn sáng', startTime: '08:00' },
    ]);
    const { container } = render(<TripsPage />);
    const line = screen.getByText(/^Tiếp theo/, { selector: 'p' });
    expect(line.textContent).toContain('08:00');
    expect(line.textContent).toContain('Ăn sáng');
    const dots = stripDots(container);
    // Time order, itinerary numbers kept: #2 (08:00, next) then #1 (18:00).
    expect(dots.map((d) => d.textContent)).toEqual(['2', '1']);
    expect(dots[0]!.className).toContain('bg-accent-400');
  });

  it('ticking the morning stop reads "done → next" left to right, never done after planned', () => {
    tripWith([
      { title: 'Chợ đêm', startTime: '18:00' },
      { title: 'Ăn sáng', startTime: '08:00', status: 'done' },
    ]);
    const { container } = render(<TripsPage />);
    const dots = stripDots(container);
    expect(dots[0]!.querySelector('svg')).toBeTruthy(); // ✓ first
    expect(dots[1]!.className).toContain('bg-accent-400'); // then the next stop
    expect(screen.getByText(/^Tiếp theo/, { selector: 'p' }).textContent).toContain('Chợ đêm');
  });

  it("today's day bar is taller (shape cue), the others are not", () => {
    useTrips.setState({ trips: [ongoingTrip('Xuyên Việt', 30, 11)], hydrated: true } as never);
    render(<TripsPage />);
    const bars = [...screen.getByRole('img', { name: 'Ngày 12 trên 30' }).children];
    const tall = bars.filter((b) => b.className.includes('h-2.5'));
    expect(tall).toHaveLength(1);
    expect(bars.indexOf(tall[0]!)).toBe(11);
    expect(tall[0]!.hasAttribute('data-today')).toBe(true);
  });
});
