import {
  Check,
  ChevronDown,
  ExternalLink,
  GripVertical,
  Link2,
  MapPin,
  Navigation,
  Pencil,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useLayoutEffect, useRef, useState, type HTMLAttributes, type Ref } from 'react';
import { hasHiddenMore, isClamped } from '../../lib/clamp';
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
      className={`inline-flex items-center gap-1 shrink-0 rounded-full px-1.5 py-0.5 text-caption font-medium whitespace-nowrap ${c.chip}`}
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

/** Card actions: icon-only 44 px targets on phones (B5 — the labelled row ran onto two
 *  lines at 360–390 px), icon + label from `sm` up. The label is the accessible name. */
const actionCls =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-chip px-1.5 text-xs whitespace-nowrap text-slate-600 hover:bg-slate-100 sm:min-h-0 sm:min-w-0 sm:py-1';
const actionLabelCls = 'hidden sm:inline';

function ActivityLinks({ activity }: { activity: Activity }) {
  const { place } = activity;
  const link = safeHttpUrl(activity.link);
  return (
    <>
      {place && (
        <>
          <a
            href={googleMapsUrl(place)}
            target="_blank"
            rel="noopener"
            aria-label="Google Maps"
            title="Google Maps"
            className={actionCls}
          >
            <ExternalLink size={16} aria-hidden="true" />
            <span className={actionLabelCls}>Google Maps</span>
          </a>
          <a
            href={directionsUrl(place)}
            target="_blank"
            rel="noopener"
            aria-label="Chỉ đường"
            title="Chỉ đường"
            className={actionCls}
          >
            <Navigation size={16} aria-hidden="true" />
            <span className={actionLabelCls}>Chỉ đường</span>
          </a>
        </>
      )}
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noopener"
          aria-label="Link"
          title="Link"
          className={actionCls}
        >
          <Link2 size={16} aria-hidden="true" />
          <span className={actionLabelCls}>Link</span>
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
  /** "Xóa" right on the card — deletes at once with an undo toast (TripPage). */
  onDelete?: () => void;
  /** "Chi phí": opens the expense form prefilled with this activity (GĐ 3 open item). */
  onLogExpense?: () => void;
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
  onDelete,
  onLogExpense,
  containerRef,
  containerProps,
  handleProps,
  handleRef,
  dragging,
}: Props) {
  const skipped = a.status === 'skipped';
  const [expanded, setExpanded] = useState(false);
  const extra = !!(a.note || a.journal);
  // Issue #20: "Xem thêm" only when something is really hidden — the one-line preview is
  // cut (measured), or a journal exists that the preview does not show. The preview keeps
  // newlines flattened (option 1 in the issue), so a short two-line note that fits on one
  // line needs no button. Re-measured on resize / rotation.
  const previewRef = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  const preview = a.note ?? a.journal;
  useLayoutEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const measure = () => setCut(isClamped(el));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [preview, expanded]);
  const hiddenMore = hasHiddenMore(a, cut);
  return (
    <div
      ref={containerRef}
      {...containerProps}
      id={`card-${a.id}`}
      onClick={onSelect}
      className={`group flex cursor-pointer gap-3 rounded-card border bg-white p-3 transition ${
        selected
          ? 'border-brand-500 ring-2 ring-brand-100'
          : 'border-slate-200 hover:border-brand-300'
      } ${dragging ? 'relative z-10 opacity-80 shadow-lg' : ''}`}
    >
      <div className="-my-1 -ml-2 flex flex-col items-center gap-1">
        {/* Drag only from this handle (44×44 touch target) — scrolling over the card
            itself never starts a drag (spec §5.2). */}
        <button
          ref={handleRef}
          type="button"
          {...handleProps}
          onClick={(e) => e.stopPropagation()}
          className="flex h-11 w-11 cursor-grab touch-none items-center justify-center rounded-chip text-slate-500 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
          title="Kéo để đổi thứ tự / thả lên tab ngày để chuyển ngày"
          aria-label={`Kéo ${a.title}`}
        >
          <GripVertical size={18} />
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
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-caption text-slate-500">
              Bỏ qua
            </span>
          )}
          {/* Phones: the planned cost joins this line, so the action row below gets the
              card's full width (B5: five 44 px actions did not fit next to a cost column). */}
          {a.plannedCost ? (
            <span className="ml-auto text-sm font-medium whitespace-nowrap text-slate-700 tabular-nums sm:hidden">
              {formatVndShort(a.plannedCost)}
            </span>
          ) : null}
        </div>
        <div
          className={`mt-0.5 font-medium break-words ${skipped ? 'text-slate-500 line-through' : ''}`}
        >
          {a.title}
        </div>
        {a.place && (
          <div className="flex items-center gap-1 text-sm text-slate-500">
            <MapPin size={14} className="shrink-0" />
            <span className="truncate">{a.place.name}</span>
          </div>
        )}
        {(extra || expanded) && (
          // The "Xem thêm / Thu gọn" toggle sits with the note it opens (B5: it used to be
          // one more item in the action row, which then wrapped on phones).
          <div className="mt-1 flex items-start gap-2">
            {expanded ? (
              <div className="min-w-0 flex-1 space-y-1 text-xs whitespace-pre-line text-slate-600">
                {a.note && <p className="italic">{a.note}</p>}
                {a.journal && (
                  <p>
                    <b>Nhật ký:</b> {a.journal}
                  </p>
                )}
              </div>
            ) : (
              <div
                ref={previewRef}
                data-testid="note-preview"
                className="line-clamp-1 min-w-0 flex-1 text-xs text-slate-500 italic"
              >
                {preview}
              </div>
            )}
            {(hiddenMore || expanded) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((v) => !v);
                }}
                aria-expanded={expanded}
                className="-my-3 inline-flex min-h-11 shrink-0 items-center gap-0.5 px-1 text-xs font-medium text-brand-700"
              >
                {expanded ? 'Thu gọn' : 'Xem thêm'}
                <ChevronDown
                  size={14}
                  className={expanded ? 'rotate-180' : ''}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        )}
        <div
          className="mt-2 -ml-1.5 flex flex-wrap items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <ActivityLinks activity={a} />
          {onLogExpense && (
            <button
              type="button"
              onClick={onLogExpense}
              aria-label="Chi phí"
              title="Chi phí"
              className={actionCls}
            >
              <Wallet size={16} aria-hidden="true" />
              <span className={actionLabelCls}>Chi phí</span>
            </button>
          )}
          <button type="button" onClick={onEdit} aria-label="Sửa" title="Sửa" className={actionCls}>
            <Pencil size={16} aria-hidden="true" />
            <span className={actionLabelCls}>Sửa</span>
          </button>
          {onDelete && (
            // Pushed to the far end, away from "Sửa" (no mis-taps), quieter than "Sửa" but
            // still 4.76:1 (slate-500; review PR #38: slate-400 was 2.56:1); red-700 on hover.
            // The undo toast is the safety net instead of a confirm on every delete.
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Xóa ${a.title}`}
              title="Xóa hoạt động"
              data-delete-for={a.id}
              className={`${actionCls} ml-auto text-slate-500! hover:bg-red-50! hover:text-red-700!`}
            >
              <Trash2 size={16} aria-hidden="true" />
              <span className={actionLabelCls}>Xóa</span>
            </button>
          )}
        </div>
      </div>
      <div className="hidden text-sm font-medium whitespace-nowrap text-slate-700 tabular-nums sm:block">
        {a.plannedCost ? formatVndShort(a.plannedCost) : ''}
      </div>
    </div>
  );
}
