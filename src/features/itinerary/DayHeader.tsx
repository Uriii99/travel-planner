import { ArrowDownWideNarrow, LayoutList, Pencil, Route, Table } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Dialog, inputCls } from '../../components/Dialog';
import { btnPrimary, btnSecondary } from '../../components/ui';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import { dayRouteUrls } from '../../lib/maps';
import { formatVnd } from '../../lib/money';
import type { Day } from '../../types/trip';

export type ListView = 'cards' | 'table';

type Props = {
  day: Day;
  index: number;
  view: ListView;
  onViewChange: (view: ListView) => void;
  onRename: (title: string) => void;
  onSortByTime: () => void;
};

export function DayHeader({ day, index, view, onViewChange, onRename, onSortByTime }: Props) {
  const [renaming, setRenaming] = useState(false);
  const acts = day.activities;
  const planned = acts.reduce((sum, a) => sum + (a.plannedCost ?? 0), 0);
  const canSort = acts.filter((a) => a.startTime).length > 1;

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <h2 className="truncate font-semibold">{day.title || `Ngày ${index + 1}`}</h2>
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            title="Đặt tên ngày"
            aria-label="Đặt tên ngày"
          >
            <Pencil size={14} />
          </button>
        </div>
        <div className="text-xs text-slate-500">
          {acts.length} hoạt động · dự kiến {formatVnd(planned)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="hidden rounded-lg bg-slate-200/70 p-1 lg:flex">
          <Segment active={view === 'cards'} onClick={() => onViewChange('cards')}>
            <LayoutList size={14} />
            Thẻ
          </Segment>
          <Segment active={view === 'table'} onClick={() => onViewChange('table')}>
            <Table size={14} />
            Bảng
          </Segment>
        </div>
        {canSort && (
          <button
            type="button"
            onClick={onSortByTime}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
            title="Sắp xếp hoạt động theo giờ bắt đầu (không có giờ xếp cuối)"
          >
            <ArrowDownWideNarrow size={14} />
            Sắp xếp theo giờ
          </button>
        )}
        <DayRouteLinks day={day} />
      </div>

      {renaming && (
        <RenameDayDialog
          day={day}
          index={index}
          onClose={() => setRenaming(false)}
          onSave={onRename}
        />
      )}
    </div>
  );
}

export function Segment({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
        active ? 'bg-white font-medium shadow-sm' : 'text-slate-500'
      }`}
    >
      {children}
    </button>
  );
}

const routeBtn =
  'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm hover:bg-slate-50';

function DayRouteLinks({ day }: { day: Day }) {
  const places = day.activities.filter((a) => a.status !== 'skipped').flatMap((a) => a.place ?? []);
  const urls = dayRouteUrls(places);

  if (urls.length === 0) {
    return (
      <span
        className={`${routeBtn} cursor-not-allowed text-slate-400 hover:bg-white`}
        title="Thêm địa điểm cho hoạt động để mở lộ trình"
      >
        <Route size={14} />
        Lộ trình cả ngày
      </span>
    );
  }
  if (urls.length === 1) {
    return (
      <a href={urls[0]} target="_blank" rel="noopener" className={routeBtn}>
        <Route size={14} />
        Lộ trình cả ngày
      </a>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-sm text-slate-500">
        <Route size={14} />
        Lộ trình:
      </span>
      {urls.map((url, i) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener"
          className={routeBtn}
          title="Mỗi chặng bắt đầu ở điểm cuối của chặng trước"
        >
          Chặng {i + 1}
        </a>
      ))}
    </div>
  );
}

type RenameProps = {
  day: Day;
  index: number;
  onClose: () => void;
  onSave: (title: string) => void;
};

function RenameDayDialog({ day, index, onClose, onSave }: RenameProps) {
  const [title, setTitle] = useState(day.title ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(title);
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Ngày ${index + 1} · ${weekdayVi(day.date)} ${formatDayMonth(day.date)}`}
      size="sm:max-w-sm"
    >
      <form onSubmit={submit} className="space-y-4">
        <input
          autoFocus
          data-autofocus
          value={title}
          maxLength={100}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="vd Đến nơi & dạo trung tâm"
          aria-label="Tên ngày"
          className={inputCls}
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Hủy
          </button>
          <button type="submit" className={btnPrimary}>
            Lưu
          </button>
        </div>
      </form>
    </Dialog>
  );
}
