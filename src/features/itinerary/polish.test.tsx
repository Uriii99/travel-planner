// @vitest-environment jsdom
/**
 * Polish GĐ 6 (v0.6.5): trip page, itinerary cards and Hôm nay fixes — issues #10, #19,
 * #20, #4 and backlog items. All data invented.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Toaster } from '../../components/Toaster';
import { dismissToast, showToast } from '../../store/toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasHiddenMore } from '../../lib/clamp';
import { addDays, todayInVietnam } from '../../lib/dates';
import { moveTargets } from '../../lib/todayLogic';
import { useAuth } from '../../store/auth';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Activity, Trip } from '../../types/trip';
import { TripFormDialog } from '../trips/TripFormDialog';
import { ActivityCard } from './ActivityCard';
import { ActivityTable } from './ActivityTable';
import { TripPage } from './TripPage';

// Chuẩn bị loads checklist templates from IndexedDB / the server — neither exists in jsdom.
vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
});
afterEach(cleanup);

function seed(offsetDays: number): Trip {
  const t = todayInVietnam();
  const trip = createTrip({
    name: 'Quy Nhơn',
    startDate: addDays(t, offsetDays),
    endDate: addDays(t, offsetDays + 2),
  });
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}

const nav = () => within(screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' }));
const tabs = () =>
  within(screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' }))
    .getAllByRole('button')
    .map((b) => b.textContent);

describe('"Chuyển sang ngày…" numbering (#19)', () => {
  // The issue's case: 4-day trip 29/11–02/12, today is day 2 (30/11).
  const days = [
    { id: 'd1', date: '2026-11-29' },
    { id: 'd2', date: '2026-11-30' },
    { id: 'd3', date: '2026-12-01' },
    { id: 'd4', date: '2026-12-02' },
  ];

  it('past and current days are left out but the rest keep their real "Ngày N"', () => {
    expect(moveTargets(days, 'd2', '2026-11-30')).toEqual([
      { id: 'd3', date: '2026-12-01', number: 3 },
      { id: 'd4', date: '2026-12-02', number: 4 },
    ]);
  });

  it('the dropdown on Hôm nay shows "Ngày 3" / "Ngày 4", not "Ngày 1" / "Ngày 2"', () => {
    const trip = seed(-1); // today = day 2 of a 3-day trip
    trip.days[1]!.activities.push({
      id: 'a',
      title: 'Eo Gió',
      category: 'sight',
      status: 'skipped',
    });
    useTrips.setState({ trips: [trip] });
    render(<TripPage id={trip.id} />);
    fireEvent.click(screen.getByRole('button', { name: /Đã xong/ })); // skipped items fold here
    fireEvent.click(screen.getByRole('button', { name: /Dời/ }));
    const options = within(screen.getByRole('combobox', { name: 'Chọn ngày đích' })).getAllByRole(
      'option',
    );
    expect(options.slice(1).map((o) => o.textContent)).toEqual([
      expect.stringMatching(/^Ngày 3 · /),
    ]);
  });
});

describe('"Xem thêm" only when something is hidden (#20)', () => {
  const card = (over: Partial<Activity>) =>
    render(
      <ActivityCard
        activity={{
          id: 'a',
          title: 'Xe đón sân bay',
          category: 'move',
          status: 'planned',
          ...over,
        }}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
      />,
    );
  /** jsdom has no layout: make the preview report whether its text is cut. */
  function previewIsCut(cut: boolean) {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(cut ? 32 : 16);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(16);
  }
  afterEach(() => vi.restoreAllMocks());

  it('logic: preview cut, or a journal the preview does not show', () => {
    expect(hasHiddenMore({}, true)).toBe(false);
    expect(hasHiddenMore({ note: 'đã cọc 500000' }, false)).toBe(false);
    expect(hasHiddenMore({ note: 'dài…' }, true)).toBe(true);
    expect(hasHiddenMore({ note: 'a', journal: 'b' }, false)).toBe(true);
  });

  it('a short note that fits: no button', () => {
    previewIsCut(false);
    card({ note: 'đã cọc 500000' });
    expect(screen.getByTestId('note-preview').textContent).toBe('đã cọc 500000');
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).toBeNull();
  });

  it('the issue case: a two-line imported note that fits on one line → no button', () => {
    previewIsCut(false);
    card({ note: '250k/chiều\nĐịa điểm: Phu Cat Airport' });
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).toBeNull();
  });

  it('a long note that is cut: button, opens the full text, then "Thu gọn"', () => {
    previewIsCut(true);
    card({ note: 'Rất dài '.repeat(30) });
    fireEvent.click(screen.getByRole('button', { name: /Xem thêm/ }));
    expect(screen.getByRole('button', { name: /Thu gọn/ })).toBeDefined();
  });
});

describe('card actions — one labelled primary + the ⋯ menu (F9, supersedes B5)', () => {
  const base = {
    id: 'a',
    title: 'Eo Gió',
    category: 'sight' as const,
    status: 'planned' as const,
    note: 'a',
    journal: 'b',
    plannedCost: 50000,
  };
  const renderCard = (activity: object) =>
    render(
      <ActivityCard
        activity={{ ...base, ...activity }}
        index={0}
        dayIndex={0}
        selected={false}
        onSelect={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        onLogExpense={() => {}}
      />,
    );

  it('with a place: primary is "Chỉ đường"; the menu holds Sửa/Chi phí/Google Maps/Link/Xóa', () => {
    renderCard({
      place: { name: 'Eo Gió', lat: 13.89, lng: 109.3 },
      link: 'https://example.com/eo-gio',
    });
    // Exactly one primary action — a labelled link, not an icon-only button.
    expect(screen.getByRole('link', { name: 'Chỉ đường' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull();
    // Everything else behind the ⋯ trigger, reachable in one more tap.
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    for (const name of ['Sửa', 'Chi phí', 'Google Maps', 'Link', 'Xóa Eo Gió']) {
      expect(screen.getByRole('menuitem', { name })).toBeDefined();
    }
    // "Chỉ đường" is NOT duplicated inside the menu (it is the primary already).
    expect(screen.queryByRole('menuitem', { name: 'Chỉ đường' })).toBeNull();
  });

  it('without a place: primary is "Sửa" and the menu does not repeat it; no directions items', () => {
    renderCard({});
    expect(screen.getByRole('button', { name: 'Sửa' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Chỉ đường' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với/ }));
    expect(screen.queryByRole('menuitem', { name: 'Sửa' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Google Maps' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Chỉ đường' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Chi phí' })).toBeDefined();
  });

  it('the note toggle sits with the note; the cost renders once inline', () => {
    renderCard({});
    const more = screen.getByRole('button', { name: /Xem thêm/ });
    expect(more.parentElement!.contains(screen.getByTestId('note-preview'))).toBe(true);
    expect(screen.getAllByText('50k')).toHaveLength(1);
  });
});

describe('desktop itinerary table has fixed columns (T1)', () => {
  it('table-fixed with set widths; only "Hoạt động" is left flexible, so it is the widest', () => {
    render(
      <ActivityTable
        dayIndex={0}
        activities={[{ id: 'a', title: 'Ăn sáng', category: 'food', status: 'planned' }]}
        selectedId={null}
        onSelect={() => {}}
        onEdit={() => {}}
      />,
    );
    const table = screen.getByTestId('activity-table');
    expect(table.className).toContain('table-fixed');
    const heads = [...table.querySelectorAll('th')].map((h) => h.textContent);
    const cols = [...table.querySelectorAll('col')].map((c) => c.className);
    expect(cols).toHaveLength(heads.length);
    expect(cols[heads.indexOf('Hoạt động')]).toBe('');
    expect(cols.filter((c) => c === '')).toHaveLength(1);
  });

  // Issue #40: no sideways scrolling at desktop widths — 6 columns, no minimum width;
  // place and note under the title, every action still reachable.
  it('fits without a minimum width; place/note under the title; actions in one column', () => {
    const place = { name: 'Bãi Sao', lat: 10.05, lng: 104.03 };
    render(
      <ActivityTable
        dayIndex={0}
        activities={[
          {
            id: 'a',
            title: 'Tắm biển',
            category: 'sight',
            status: 'planned',
            place,
            note: 'Mang kem chống nắng',
            link: 'https://example.com/review',
          },
        ]}
        selectedId={null}
        onSelect={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    const table = screen.getByTestId('activity-table');
    expect(table.className).not.toMatch(/min-w-/);
    expect(table.parentElement!.className).not.toContain('overflow-x-auto');
    expect([...table.querySelectorAll('th')]).toHaveLength(6);
    const row = within(document.getElementById('row-a')!);
    expect(row.getByText('Bãi Sao')).toBeDefined();
    expect(row.getByText('Mang kem chống nắng')).toBeDefined();
    expect(row.getByRole('link', { name: 'Chỉ đường tới Tắm biển' })).toBeDefined();
    expect(row.getByRole('link', { name: 'Link của Tắm biển' })).toBeDefined();
    expect(row.getByRole('button', { name: 'Sửa Tắm biển' })).toBeDefined();
    expect(row.getByRole('button', { name: 'Xóa Tắm biển' })).toBeDefined();
  });

  it('a row is selectable from the keyboard: its title is a pressed/unpressed button', () => {
    const onSelect = vi.fn();
    const acts = [
      { id: 'a', title: 'Tắm biển', category: 'sight' },
      { id: 'b', title: 'Ăn tối', category: 'food' },
    ] as Activity[];
    const { rerender } = render(
      <ActivityTable
        dayIndex={0}
        activities={acts}
        selectedId="a"
        onSelect={onSelect}
        onEdit={() => {}}
      />,
    );
    const pick = screen.getByRole('button', { name: 'Ăn tối' });
    expect(pick.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Tắm biển' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(pick); // Enter / Space on a <button> fire click
    expect(onSelect).toHaveBeenCalledTimes(1); // not twice through the row's own handler
    expect(onSelect).toHaveBeenCalledWith('b');
    rerender(
      <ActivityTable
        dayIndex={0}
        activities={acts}
        selectedId="b"
        onSelect={onSelect}
        onEdit={() => {}}
      />,
    );
    expect(pick.getAttribute('aria-pressed')).toBe('true');
  });

  it('"Xem trên bản đồ" only on activities that have a place (review PR #46)', () => {
    render(
      <ActivityTable
        dayIndex={0}
        activities={
          [
            {
              id: 'a',
              title: 'Có chỗ',
              category: 'sight',
              place: { name: 'Bãi Sao', lat: 10, lng: 104 },
            },
            { id: 'b', title: 'Không chỗ', category: 'food' },
          ] as Activity[]
        }
        selectedId={null}
        onSelect={() => {}}
        onEdit={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'Có chỗ' }).getAttribute('title')).toBe(
      'Xem trên bản đồ',
    );
    expect(screen.getByRole('button', { name: 'Không chỗ' }).hasAttribute('title')).toBe(false);
  });
});

describe('Hôm nay before the trip uses the brand tokens (B4)', () => {
  it('no sky / indigo left: palette tokens only (sunset hero, no gradient)', () => {
    const trip = seed(5);
    render(<TripPage id={trip.id} />);
    fireEvent.click(nav().getByRole('button', { name: 'Hôm nay' }));
    const html = document.querySelector('main')!.innerHTML;
    expect(html).not.toMatch(/\b(from|to|text|bg)-(sky|indigo)-/);
    expect(html).toContain('bg-accent-400');
    expect(html).not.toContain('bg-gradient');
  });
});

describe('dialogs put the keyboard on their first field (B7)', () => {
  it('"Kế hoạch mới" focuses the trip name once the dialog is open', () => {
    render(<TripFormDialog onClose={() => {}} onSubmit={() => {}} />);
    expect(document.activeElement).toBe(screen.getByLabelText('Tên kế hoạch'));
  });

  it('"Thêm hoạt động" focuses the activity name (editing does not steal focus)', () => {
    const trip = seed(5);
    render(<TripPage id={trip.id} />);
    fireEvent.click(screen.getAllByRole('button', { name: /Thêm hoạt động/ })[0]!);
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.getAttribute('data-autofocus')).toBe('true');
  });
});

describe('toast does not cover Chuẩn bị add bar on desktop (B8)', () => {
  it('raised while the Chuẩn bị tab is open, back to normal when leaving it', () => {
    const trip = seed(5);
    render(
      <>
        <TripPage id={trip.id} />
        <Toaster />
      </>,
    );
    act(() => {
      showToast('Thêm 2 món, 1 món đã có');
    });
    expect(screen.getByText('Thêm 2 món, 1 món đã có').parentElement!.className).toContain(
      'lg:bottom-6',
    );
    fireEvent.click(nav().getByRole('button', { name: 'Chuẩn bị' }));
    const toast = screen.getByText('Thêm 2 món, 1 món đã có').parentElement!;
    expect(toast.className).toContain('lg:bottom-24');
    expect(toast.className).not.toContain('lg:bottom-6');
    fireEvent.click(nav().getByRole('button', { name: 'Lịch trình' }));
    expect(screen.getByText('Thêm 2 món, 1 món đã có').parentElement!.className).toContain(
      'lg:bottom-6',
    );
    act(() => dismissToast());
  });
});

describe('trip tabs (#10)', () => {
  it('Lịch trình comes first; an upcoming trip opens on it', () => {
    const trip = seed(5);
    render(<TripPage id={trip.id} />);
    expect(tabs()).toEqual(['Lịch trình', 'Hôm nay', 'Đặt chỗ', 'Chi tiêu', 'Chuẩn bị']);
    expect(nav().getByRole('button', { name: 'Lịch trình' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('an ongoing trip still opens on Hôm nay — only the order changed', () => {
    const trip = seed(-1);
    render(<TripPage id={trip.id} />);
    expect(tabs()[0]).toBe('Lịch trình');
    expect(nav().getByRole('button', { name: 'Hôm nay' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });
});
