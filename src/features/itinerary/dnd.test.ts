import { describe, expect, it } from 'vitest';
import { moveActivity } from '../../store/tripOps';
import type { Activity, Day, Trip } from '../../types/trip';
import { dayDropId, isDayDropId, resolveDrop } from './dnd';

const act = (id: string): Activity => ({ id, title: id, category: 'other', status: 'planned' });
const day = (id: string, ...ids: string[]): Day => ({
  id,
  date: '2026-12-18',
  activities: ids.map(act),
});

describe('drop ids', () => {
  it('marks day tabs', () => {
    expect(isDayDropId(dayDropId('d2'))).toBe(true);
    expect(isDayDropId('a1')).toBe(false);
  });
});

describe('resolveDrop', () => {
  const d1 = day('d1', 'a', 'b', 'c');

  it('reorders within the day to the target position', () => {
    expect(resolveDrop(d1, 'a', 'c')).toEqual({ toDayId: 'd1', toIndex: 2 });
    expect(resolveDrop(d1, 'c', 'a')).toEqual({ toDayId: 'd1', toIndex: 0 });
  });

  it('moves to the end of another day when dropped on its tab', () => {
    expect(resolveDrop(d1, 'b', dayDropId('d2'))).toEqual({ toDayId: 'd2' });
  });

  it('ignores drops on itself, its own tab, nothing, or unknown items', () => {
    expect(resolveDrop(d1, 'a', 'a')).toBeNull();
    expect(resolveDrop(d1, 'a', dayDropId('d1'))).toBeNull();
    expect(resolveDrop(d1, 'a', null)).toBeNull();
    expect(resolveDrop(d1, 'a', 'zzz')).toBeNull();
  });

  it('matches arrayMove semantics when applied with moveActivity', () => {
    const trip = { days: [d1, day('d2', 'x')] } as Trip;
    const order = (t: Trip, i: number) => t.days[i]!.activities.map((a) => a.id);
    const apply = (activeId: string, overId: string) => {
      const r = resolveDrop(d1, activeId, overId)!;
      return moveActivity(trip, activeId, r.toDayId, r.toIndex);
    };
    expect(order(apply('a', 'c'), 0)).toEqual(['b', 'c', 'a']);
    expect(order(apply('c', 'b'), 0)).toEqual(['a', 'c', 'b']);
    const moved = apply('b', dayDropId('d2'));
    expect(order(moved, 0)).toEqual(['a', 'c']);
    expect(order(moved, 1)).toEqual(['x', 'b']);
  });
});
