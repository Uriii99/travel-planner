// @vitest-environment jsdom
/** Issue #43: the banner for a trip edited in two tabs at once. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
});
