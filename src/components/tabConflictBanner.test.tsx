// @vitest-environment jsdom
/** Issue #43: the banner for a trip edited in two tabs at once. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSync } from '../store/sync';
import { useTrips } from '../store/trips';
import { createTrip } from '../store/tripOps';
import { SyncBadge } from './SyncBadge';

afterEach(cleanup);

describe('tab conflict banner (issue #43)', () => {
  it('names the trip and offers both choices', () => {
    const mine = createTrip({ name: 'Phú Quốc', startDate: '2026-12-10', endDate: '2026-12-11' });
    const resolve = vi.fn();
    useTrips.setState({
      trips: [mine],
      tabConflicts: [{ id: mine.id, mine, theirs: { ...mine, budget: 1 } }],
      resolveTabConflict: resolve,
    });
    render(<SyncBadge />);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Sửa cùng lúc ở hai tab');
    expect(alert.textContent).toContain('“Phú Quốc” vừa được sửa ở tab khác');
    fireEvent.click(screen.getByRole('button', { name: 'Giữ bản ở tab này' }));
    expect(resolve).toHaveBeenCalledWith(mine.id, 'mine');
    fireEvent.click(screen.getByRole('button', { name: 'Dùng bản tab kia' }));
    expect(resolve).toHaveBeenCalledWith(mine.id, 'theirs');
  });

  it('nothing open → no banner', () => {
    useTrips.setState({ tabConflicts: [] });
    render(<SyncBadge />);
    expect(screen.queryByText('Sửa cùng lúc ở hai tab')).toBeNull();
  });

  it('a deletion on one side gets labels that say what happens', () => {
    const t = createTrip({ name: 'Huế', startDate: '2026-12-20', endDate: '2026-12-21' });
    useTrips.setState({ trips: [], tabConflicts: [{ id: t.id, mine: null, theirs: t }] });
    render(<SyncBadge />);
    expect(screen.getByText(/đã bị xóa ở tab này/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Xóa kế hoạch' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Giữ bản tab kia' })).toBeDefined();
    cleanup();
    useTrips.setState({ trips: [t], tabConflicts: [{ id: t.id, mine: t, theirs: null }] });
    render(<SyncBadge />);
    expect(screen.getByRole('button', { name: 'Giữ bản ở tab này' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Chấp nhận xóa' })).toBeDefined();
  });

  it('a tab conflict and a server conflict share ONE stack (no box hides the other)', () => {
    const t = createTrip({ name: 'Đà Lạt', startDate: '2026-12-20', endDate: '2026-12-21' });
    const u = createTrip({ name: 'Sa Pa', startDate: '2026-12-20', endDate: '2026-12-21' });
    useTrips.setState({ trips: [t, u], tabConflicts: [{ id: t.id, mine: t, theirs: t }] });
    useSync.setState({ conflicts: { [u.id]: u } });
    render(<SyncBadge />);
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.textContent).toContain('Sửa cùng lúc ở hai tab');
    expect(alerts[0]!.textContent).toContain('Xung đột phiên bản');
    useSync.setState({ conflicts: {} });
  });

  it('the invalid-data banner joins the same stack too', () => {
    const t = createTrip({ name: 'Đà Lạt', startDate: '2026-12-20', endDate: '2026-12-21' });
    useTrips.setState({ trips: [t], tabConflicts: [{ id: t.id, mine: t, theirs: t }] });
    useSync.setState({ invalidTrips: { [t.id]: true } } as never);
    render(<SyncBadge />);
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.textContent).toContain('Dữ liệu kế hoạch không hợp lệ');
    expect(alerts[0]!.textContent).toContain('Sửa cùng lúc ở hai tab');
    useSync.setState({ invalidTrips: {} } as never);
  });
});
