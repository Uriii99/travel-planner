import { Link2, Navigation, Pencil, Trash2 } from 'lucide-react';
import { formatTimeRange } from '../../lib/dates';
import { directionsUrl } from '../../lib/maps';
import { formatVnd } from '../../lib/money';
import { safeHttpUrl } from '../../lib/url';
import type { Activity } from '../../types/trip';
import { CategoryChip, NumberBadge } from './ActivityCard';

type Props = {
  activities: Activity[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onEdit: (activity: Activity) => void;
  onDelete?: (activity: Activity) => void;
};

const th = 'px-2 py-2 xl:px-3 text-left font-medium whitespace-nowrap text-slate-500';

/**
 * Desktop itinerary table (T1, spec §5.2): fixed column widths like the GĐ 5 import
 * preview — with auto layout a long note or place squeezed "Hoạt động" to a sliver. Every
 * narrow column has a set width; "Hoạt động" takes all that is left, so it is the widest.
 * Long text wraps inside its column; below the minimum width the table scrolls sideways
 * inside its box instead of squeezing.
 */
export function ActivityTable({ activities, selectedId, onSelect, onEdit, onDelete }: Props) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[56rem] table-fixed text-sm" data-testid="activity-table">
        <colgroup>
          <col className="w-9" />
          <col className="w-[5.75rem]" />
          <col />
          <col className="w-[7.5rem]" />
          <col className="w-24" />
          <col className="w-24" />
          <col className="w-[7.5rem]" />
          <col className="w-24" />
          <col className="w-[4.5rem]" />
        </colgroup>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            <th className={th}>#</th>
            <th className={th}>Giờ</th>
            <th className={th}>Hoạt động</th>
            <th className={th}>Địa điểm</th>
            <th className={th}>Loại</th>
            <th className={`${th} text-right`}>Chi phí</th>
            <th className={th}>Ghi chú</th>
            <th className={th}>Google Maps</th>
            <th className={th}>
              <span className="sr-only">Sửa</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {activities.map((a, i) => {
            const skipped = a.status === 'skipped';
            const link = safeHttpUrl(a.link);
            return (
              <tr
                key={a.id}
                id={`row-${a.id}`}
                onClick={() => onSelect(a.id)}
                className={`cursor-pointer border-b border-slate-100 last:border-0 hover:bg-brand-50/50 ${
                  a.id === selectedId ? 'bg-brand-50' : ''
                } ${skipped ? 'text-slate-400' : ''}`}
              >
                <td className="px-2 py-2 xl:px-3">
                  <NumberBadge activity={a} index={i} small />
                </td>
                <td className="px-2 py-2 xl:px-3 whitespace-nowrap tabular-nums">
                  {formatTimeRange(a.startTime, a.endTime)}
                </td>
                <td
                  className={`px-2 py-2 font-medium break-words xl:px-3 ${skipped ? 'line-through' : ''}`}
                >
                  {a.title}
                </td>
                <td className="px-2 py-2 break-words text-slate-600 xl:px-3">
                  {a.place?.name ?? '–'}
                </td>
                <td className="px-2 py-2 xl:px-3">
                  <CategoryChip category={a.category} />
                </td>
                <td className="px-2 py-2 xl:px-3 text-right whitespace-nowrap tabular-nums">
                  {a.plannedCost ? formatVnd(a.plannedCost) : '–'}
                </td>
                <td className="px-2 py-2 text-xs break-words whitespace-pre-line text-slate-500 xl:px-3">
                  {a.note}
                </td>
                <td
                  className="px-2 py-2 xl:px-3 whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* One link: directions in Google Maps (opens the app on phones). */}
                  {a.place ? (
                    <a
                      href={directionsUrl(a.place)}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                    >
                      <Navigation size={14} />
                      Chỉ đường
                    </a>
                  ) : (
                    <span className="text-slate-400">–</span>
                  )}
                </td>
                <td className="px-2 py-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  {link && (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                      title="Mở link của hoạt động"
                      aria-label={`Link của ${a.title}`}
                    >
                      <Link2 size={14} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(a)}
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                    title="Sửa"
                    aria-label={`Sửa ${a.title}`}
                  >
                    <Pencil size={14} />
                  </button>
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(a)}
                      data-delete-for={a.id}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                      title="Xóa hoạt động"
                      aria-label={`Xóa ${a.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
          {activities.length === 0 && (
            <tr>
              <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                Chưa có hoạt động nào trong ngày này.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
