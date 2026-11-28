import type { Day } from '../../types/trip';

const DAY_PREFIX = 'day:';

export const dayDropId = (dayId: string) => `${DAY_PREFIX}${dayId}`;
export const isDayDropId = (id: string | number) => String(id).startsWith(DAY_PREFIX);

/**
 * Where an activity dragged within `day` should go when released over `overId`:
 * another activity of the day → its position; a day tab → end of that day.
 * Null means nothing changes.
 */
export function resolveDrop(
  day: Day,
  activeId: string,
  overId: string | null,
): { toDayId: string; toIndex?: number } | null {
  if (!overId || overId === activeId) return null;
  if (isDayDropId(overId)) {
    const toDayId = overId.slice(DAY_PREFIX.length);
    return toDayId === day.id ? null : { toDayId };
  }
  const from = day.activities.findIndex((a) => a.id === activeId);
  const to = day.activities.findIndex((a) => a.id === overId);
  if (from < 0 || to < 0) return null;
  return { toDayId: day.id, toIndex: to };
}
