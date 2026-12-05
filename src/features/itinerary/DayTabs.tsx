import { useDroppable } from '@dnd-kit/core';
import { useEffect, useRef } from 'react';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import type { Day } from '../../types/trip';
import { dayDropId } from './dnd';

type Props = {
  days: Day[];
  current: number;
  today: string;
  onSelect: (index: number) => void;
};

export function DayTabs({ days, current, today, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current
      ?.querySelector<HTMLElement>(`[data-day-index="${current}"]`)
      // `?.` on the call too: jsdom has no scrollIntoView.
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [current]);

  return (
    <div
      ref={scroller}
      role="tablist"
      aria-label="Các ngày"
      className="scrollbar-none mb-3 flex gap-2 overflow-x-auto pb-1"
    >
      {days.map((d, i) => (
        <DayTab
          key={d.id}
          day={d}
          index={i}
          active={i === current}
          isToday={d.date === today}
          onSelect={() => onSelect(i)}
        />
      ))}
    </div>
  );
}

type TabProps = {
  day: Day;
  index: number;
  active: boolean;
  isToday: boolean;
  onSelect: () => void;
};

function DayTab({ day, index, active, isToday, onSelect }: TabProps) {
  // Dropping a dragged activity on a tab moves it to the end of that day.
  const { setNodeRef, isOver, active: dragging } = useDroppable({ id: dayDropId(day.id) });
  const target = isOver && !!dragging && !active;
  return (
    <button
      ref={setNodeRef}
      type="button"
      role="tab"
      aria-selected={active}
      data-day-index={index}
      onClick={onSelect}
      className={`shrink-0 rounded-chip border px-3 py-2 text-left transition ${
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : target
            ? 'scale-105 border-brand-500 bg-brand-50 ring-2 ring-brand-200'
            : `border-slate-200 bg-white hover:border-brand-300 ${dragging ? 'border-dashed' : ''}`
      }`}
    >
      <div
        className={`flex items-center gap-1 text-xs ${active ? 'text-brand-100' : 'text-slate-500'}`}
      >
        {isToday && (
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-white' : 'bg-brand-500'}`}
          />
        )}
        {weekdayVi(day.date)}
        {isToday ? ' · Hôm nay' : ''}
        {day.activities.length > 0 ? (
          ` · ${day.activities.length} HĐ`
        ) : (
          <span className={active ? 'text-brand-200' : 'text-slate-500 italic'}> · Trống</span>
        )}
      </div>
      <div className="text-sm font-semibold whitespace-nowrap">
        Ngày {index + 1} · {formatDayMonth(day.date)}
      </div>
    </button>
  );
}
