import { useEffect, useRef } from 'react';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import type { Day } from '../../types/trip';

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
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-day-index={index}
      onClick={onSelect}
      className={`shrink-0 rounded-lg border px-3 py-2 text-left transition ${
        active
          ? 'border-blue-600 bg-blue-600 text-white'
          : 'border-slate-200 bg-white hover:border-blue-300'
      }`}
    >
      <div className={`text-xs ${active ? 'text-blue-100' : 'text-slate-500'}`}>
        {weekdayVi(day.date)}
        {isToday ? ' · Hôm nay' : ''}
        {day.activities.length > 0 && ` · ${day.activities.length} HĐ`}
      </div>
      <div className="text-sm font-semibold whitespace-nowrap">
        Ngày {index + 1} · {formatDayMonth(day.date)}
      </div>
    </button>
  );
}
