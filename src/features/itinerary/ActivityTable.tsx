import { Pencil } from 'lucide-react';
import { formatTimeRange } from '../../lib/dates';
import { formatVnd } from '../../lib/money';
import type { Activity } from '../../types/trip';
import { ActivityLinks, CategoryChip, NumberBadge } from './ActivityCard';

type Props = {
  activities: Activity[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onEdit: (activity: Activity) => void;
};

const th = 'px-3 py-2 text-left font-medium whitespace-nowrap text-slate-500';

export function ActivityTable({ activities, selectedId, onSelect, onEdit }: Props) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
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
            return (
              <tr
                key={a.id}
                id={`row-${a.id}`}
                onClick={() => onSelect(a.id)}
                className={`cursor-pointer border-b border-slate-100 last:border-0 hover:bg-blue-50/50 ${
                  a.id === selectedId ? 'bg-blue-50' : ''
                } ${skipped ? 'text-slate-400' : ''}`}
              >
                <td className="px-3 py-2">
                  <NumberBadge activity={a} index={i} small />
                </td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                  {formatTimeRange(a.startTime, a.endTime)}
                </td>
                <td className={`px-3 py-2 font-medium ${skipped ? 'line-through' : ''}`}>
                  {a.title}
                </td>
                <td className="px-3 py-2 text-slate-600">{a.place?.name ?? '–'}</td>
                <td className="px-3 py-2">
                  <CategoryChip category={a.category} />
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                  {a.plannedCost ? formatVnd(a.plannedCost) : '–'}
                </td>
                <td className="max-w-[180px] px-3 py-2 text-xs whitespace-pre-line text-slate-500">
                  {a.note}
                </td>
                <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-2 whitespace-nowrap">
                    <ActivityLinks activity={a} compact />
                  </div>
                </td>
                <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => onEdit(a)}
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                    title="Sửa"
                    aria-label={`Sửa ${a.title}`}
                  >
                    <Pencil size={14} />
                  </button>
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
