import { useDroppable } from '@dnd-kit/core';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import type { Day } from '../../types/trip';
import { dayBgCls } from './dayColors';
import { dayDropId } from './dnd';

type Props = {
  days: Day[];
  current: number;
  today: string;
  onSelect: (index: number) => void;
};

/**
 * Scrollable day strip (F16, GĐ 8 UI-3). Three behaviours on top of the plain row:
 *
 *  - the edge fade appears ONLY on the side that still has content to scroll to
 *    (scrollLeft/scrollWidth, re-measured on scroll/resize — Tailwind v4.3 mask
 *    utilities, no inline style);
 *  - every tab carries the day's colour dot (decision 1b);
 *  - the tablist follows the ARIA tabs keyboard pattern: roving tabindex (only the
 *    selected tab is in the Tab order) and ArrowLeft/Right/Home/End with automatic
 *    activation. Drag-and-drop onto a tab keeps working exactly as before.
 */
export function DayTabs({ days, current, today, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState<'none' | 'left' | 'right' | 'both'>('none');

  useEffect(() => {
    scroller.current
      ?.querySelector<HTMLElement>(`[data-day-index="${current}"]`)
      // `?.` on the call too: jsdom has no scrollIntoView.
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [current]);

  // Edge-fade state: recompute whenever the user scrolls or the strip/tabs resize.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      const canLeft = el.scrollLeft > 1;
      const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setFade(canLeft && canRight ? 'both' : canRight ? 'right' : canLeft ? 'left' : 'none');
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    if (typeof ResizeObserver === 'undefined')
      return () => el.removeEventListener('scroll', measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // Tabs change width on their own (" · Trống" appears/disappears, fonts settle) while
    // the strip box stays put — watch every tab so scrollWidth changes re-measure too.
    for (const tab of el.children) ro.observe(tab);
    return () => {
      el.removeEventListener('scroll', measure);
      ro.disconnect();
    };
    // Re-run when days are added/removed: new tabs need observing and scrollWidth moved.
  }, [days.length]);

  const maskCls =
    fade === 'both'
      ? 'mask-x-from-88%'
      : fade === 'right'
        ? 'mask-r-from-88%'
        : fade === 'left'
          ? 'mask-l-from-88%'
          : '';

  // ARIA tabs keyboard pattern — automatic activation: the arrow both moves focus and
  // switches the day (switching is local and instant, so no separate commit step).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End')
      return;
    e.preventDefault();
    const last = days.length - 1;
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? last
          : e.key === 'ArrowRight'
            ? (current + 1) % days.length
            : (current - 1 + days.length) % days.length;
    // Same day (Home on the first, End on the last, one-day trip): nothing to switch.
    if (next !== current) onSelect(next);
    // Focus follows the selection — React re-renders first, so defer one tick.
    setTimeout(() => {
      scroller.current?.querySelector<HTMLElement>(`[data-day-index="${next}"]`)?.focus();
    }, 0);
  };

  return (
    <div
      ref={scroller}
      role="tablist"
      aria-label="Các ngày"
      onKeyDown={onKeyDown}
      className={`scrollbar-none mb-3 flex gap-2 overflow-x-auto pb-1 ${maskCls}`}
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
      tabIndex={active ? 0 : -1}
      data-day-index={index}
      onClick={onSelect}
      className={`shrink-0 rounded-chip border px-3 py-2 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
        active
          ? 'border-brand-600 bg-brand-400 text-brand-900'
          : target
            ? 'scale-105 border-brand-500 bg-brand-50 ring-2 ring-brand-200'
            : `border-slate-200 bg-white hover:border-brand-300 ${dragging ? 'border-dashed' : ''}`
      }`}
    >
      <div
        className={`flex items-center gap-1 text-xs ${active ? 'text-brand-900' : 'text-slate-500'}`}
      >
        {isToday && (
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-brand-900' : 'bg-brand-500'}`}
          />
        )}
        {weekdayVi(day.date)}
        {isToday ? ' · Hôm nay' : ''}
        {day.activities.length > 0 ? (
          ` · ${day.activities.length} HĐ`
        ) : (
          <span className={active ? 'text-brand-800 italic' : 'text-slate-500 italic'}>
            {' '}
            · Trống
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap">
        {/* Day-colour dot (1b): the same colour as the order dots on the cards, the table
            and the map markers of this day — decorative, the text carries the meaning. */}
        {/* On the active (light aqua brand-400) fill the day dots sit at ~3:1, so the dot
            keeps a white halo there to stand out (review UI-3); the tab's ink is brand-900 /
            brand-800 (≥ 4.5:1 on brand-400, contrast.test). */}
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${dayBgCls(index)} ${
            active ? 'ring-2 ring-white' : ''
          }`}
        />
        Ngày {index + 1} · {formatDayMonth(day.date)}
      </div>
    </button>
  );
}
