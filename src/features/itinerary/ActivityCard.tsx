import { Check, ExternalLink, GripVertical, Link2, MapPin, Navigation, Pencil } from 'lucide-react';
import type { HTMLAttributes, Ref } from 'react';
import { formatTimeRange } from '../../lib/dates';
import { directionsUrl, googleMapsUrl } from '../../lib/maps';
import { formatVndShort } from '../../lib/money';
import { safeHttpUrl } from '../../lib/url';
import type { Activity, ActivityCategory } from '../../types/trip';
import { CATEGORIES, STATUS_BG } from './categories';

export function CategoryChip({ category }: { category: ActivityCategory }) {
  const c = CATEGORIES[category];
  const Icon = c.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${c.chip}`}
    >
      <Icon size={12} />
      {c.label}
    </span>
  );
}

export function NumberBadge({
  activity,
  index,
  small,
}: {
  activity: Activity;
  index: number;
  small?: boolean;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${small ? 'h-6 w-6' : 'h-7 w-7'} ${STATUS_BG[activity.status]}`}
    >
      {activity.status === 'done' ? <Check size={14} /> : index + 1}
    </span>
  );
}

const actionCls =
  'inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs whitespace-nowrap text-slate-600 hover:bg-slate-100';

export function ActivityLinks({ activity, compact }: { activity: Activity; compact?: boolean }) {
  const { place } = activity;
  const link = safeHttpUrl(activity.link);
  const cls = compact ? 'inline-flex items-center gap-1 text-blue-600 hover:underline' : actionCls;
  return (
    <>
      {place && (
        <>
          <a href={googleMapsUrl(place)} target="_blank" rel="noopener" className={cls}>
            <ExternalLink size={14} />
            {compact ? 'Mở' : 'Google Maps'}
          </a>
          <a href={directionsUrl(place)} target="_blank" rel="noopener" className={cls}>
            <Navigation size={14} />
            {compact ? 'Đường' : 'Chỉ đường'}
          </a>
        </>
      )}
      {link && (
        <a href={link} target="_blank" rel="noopener" className={cls}>
          <Link2 size={14} />
          Link
        </a>
      )}
    </>
  );
}

type Props = {
  activity: Activity;
  index: number;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  /** Sortable wiring (ref, style, listeners) supplied by the drag-and-drop wrapper. */
  containerRef?: Ref<HTMLDivElement>;
  containerProps?: HTMLAttributes<HTMLDivElement>;
  handleProps?: HTMLAttributes<HTMLButtonElement>;
  handleRef?: Ref<HTMLButtonElement>;
  dragging?: boolean;
};

export function ActivityCard({
  activity: a,
  index,
  selected,
  onSelect,
  onEdit,
  containerRef,
  containerProps,
  handleProps,
  handleRef,
  dragging,
}: Props) {
  const skipped = a.status === 'skipped';
  return (
    <div
      ref={containerRef}
      {...containerProps}
      id={`card-${a.id}`}
      onClick={onSelect}
      className={`group flex cursor-pointer gap-3 rounded-xl border bg-white p-3 transition ${
        selected ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-300'
      } ${dragging ? 'relative z-10 opacity-80 shadow-lg' : ''}`}
    >
      <div className="flex flex-col items-center gap-2 pt-0.5">
        <button
          ref={handleRef}
          type="button"
          {...handleProps}
          onClick={(e) => e.stopPropagation()}
          className="cursor-grab touch-none rounded p-0.5 text-slate-300 hover:text-slate-500 active:cursor-grabbing"
          title="Kéo để đổi thứ tự / thả lên tab ngày để chuyển ngày"
          aria-label={`Kéo ${a.title}`}
        >
          <GripVertical size={14} />
        </button>
        <NumberBadge activity={a} index={index} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {(a.startTime || a.endTime) && (
            <span className="text-sm font-semibold text-slate-500 tabular-nums">
              {formatTimeRange(a.startTime, a.endTime)}
            </span>
          )}
          <CategoryChip category={a.category} />
          {skipped && (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
              Bỏ qua
            </span>
          )}
        </div>
        <div
          className={`mt-0.5 font-medium break-words ${skipped ? 'text-slate-400 line-through' : ''}`}
        >
          {a.title}
        </div>
        {a.place && (
          <div className="flex items-center gap-1 text-sm text-slate-500">
            <MapPin size={14} className="shrink-0" />
            <span className="truncate">{a.place.name}</span>
          </div>
        )}
        {a.note && (
          <div className="mt-1 text-xs whitespace-pre-line text-slate-500 italic">{a.note}</div>
        )}
        <div
          className="mt-2 -ml-1.5 flex flex-wrap items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <ActivityLinks activity={a} />
          <button type="button" onClick={onEdit} className={actionCls}>
            <Pencil size={14} />
            Sửa
          </button>
        </div>
      </div>
      <div className="text-sm font-medium whitespace-nowrap text-slate-700">
        {a.plannedCost ? formatVndShort(a.plannedCost) : ''}
      </div>
    </div>
  );
}
