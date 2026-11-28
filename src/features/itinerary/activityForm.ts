import { parseVnd } from '../../lib/money';
import { safeHttpUrl } from '../../lib/url';
import type { ActivityInput } from '../../store/tripOps';
import type { Activity, ActivityCategory, Place } from '../../types/trip';

export type ActivityFormValues = {
  title: string;
  startTime: string;
  endTime: string;
  category: ActivityCategory;
  cost: string;
  note: string;
  link: string;
  dayId: string;
  place: Place | null;
};

export type ActivityFormErrors = Partial<Record<'title' | 'time' | 'cost' | 'link', string>>;

export const TITLE_MAX = 200;
export const NOTE_MAX = 2000;

export function toFormValues(activity: Activity | undefined, dayId: string): ActivityFormValues {
  return {
    title: activity?.title ?? '',
    startTime: activity?.startTime ?? '',
    endTime: activity?.endTime ?? '',
    category: activity?.category ?? 'sight',
    cost: activity?.plannedCost != null ? String(activity.plannedCost) : '',
    note: activity?.note ?? '',
    link: activity?.link ?? '',
    dayId,
    place: activity?.place ?? null,
  };
}

const opt = (s: string) => s.trim() || undefined;

/**
 * Validate the form. On success returns every editable field (absent ones as undefined)
 * so the result can be used both to create and to patch an activity.
 */
export function fromFormValues(
  v: ActivityFormValues,
): { ok: true; input: ActivityInput } | { ok: false; errors: ActivityFormErrors } {
  const errors: ActivityFormErrors = {};
  const title = v.title.trim();
  if (!title) errors.title = 'Nhập tên hoạt động';
  else if (title.length > TITLE_MAX) errors.title = `Tối đa ${TITLE_MAX} ký tự`;

  if (v.startTime && v.endTime && v.endTime <= v.startTime)
    errors.time = 'Giờ kết thúc phải sau giờ bắt đầu';

  const cost = v.cost.trim() ? parseVnd(v.cost) : undefined;
  if (cost === null) errors.cost = 'Chưa hiểu số tiền này (vd 50k, 1tr2, 150000)';

  const link = v.link.trim() ? safeHttpUrl(v.link) : undefined;
  if (link === null) errors.link = 'Link phải là địa chỉ web (http/https)';

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    input: {
      title,
      startTime: v.startTime || undefined,
      endTime: v.endTime || undefined,
      category: v.category,
      plannedCost: cost ?? undefined,
      note: opt(v.note.slice(0, NOTE_MAX)),
      link: link ?? undefined,
      place: v.place ? { ...v.place, name: v.place.name.trim() || title } : undefined,
    },
  };
}
