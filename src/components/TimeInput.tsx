import { Clock } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { formatTime, maskTime, nearestIndex, parseTime, splitTime } from '../lib/time';
import { vietnamMinutes } from '../lib/todayLogic';
import { LG_QUERY, useMediaQuery } from '../lib/useMediaQuery';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Sheet } from './Sheet';

/** Row height of a drum (44 px touch target, spec §1.2). */
const ROW = 44;
/** Quiet time after the last scroll event before reading the settled row. */
const SETTLE_MS = 120;

type Props = {
  value: string; // "HH:MM" or ""
  onChange: (value: string) => void; // "HH:MM" or "" (cleared)
  id?: string;
  'aria-label'?: string;
  disabled?: boolean;
  /** Classes of the field box (border, padding, text size) — like DateInput. */
  className?: string;
  /** Title of the picker ("Giờ bắt đầu", "Khởi hành"…). */
  pickerTitle?: string;
  /**
   * Told whether the field holds a time that can be saved: false after leaving it with an
   * unfinished / impossible time ("18:3"), true once it is valid again. The form must not
   * save meanwhile — otherwise the OLD value is saved and the red line vanishes with the
   * dialog (review PR #26). Use `useTimeFields` (lib/useTimeFields.ts).
   */
  onValidityChange?: (valid: boolean) => void;
};

/**
 * 24-hour time field (issue #5) replacing <input type="time">, whose look follows the
 * browser locale (6:30 AM/PM on many phones) — the cost of a wrong AM/PM on a ride to the
 * airport is a missed flight. Two ways in, one value:
 * - type: a numeric "HH:MM" mask ("1830" → "18:30"; impossible hours/minutes refused),
 * - the clock button: a drum picker — Giờ 0–23 / Phút 0–59, no AM/PM — as a bottom sheet
 *   on phones, a small centred dialog on desktop.
 */
export function TimeInput({
  value,
  onChange,
  id,
  disabled,
  className = '',
  pickerTitle = 'Chọn giờ',
  onValidityChange,
  ...rest
}: Props) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  const errorId = useId();

  // Follow outside changes (picker, form reset) — adjusted during render, like DateInput.
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
    setBad(false);
  }

  const commit = () => {
    const parsed = parseTime(draft);
    if (parsed === null) {
      setBad(true);
      onValidityChange?.(false);
      return;
    }
    setBad(false);
    onValidityChange?.(true);
    setDraft(parsed);
    if (parsed !== value) onChange(parsed);
  };

  return (
    <span className="block w-full min-w-0">
      <span
        className={`flex min-w-0 items-center focus-within:border-brand-500 ${disabled ? 'opacity-50' : ''} ${className}`}
      >
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="HH:MM"
          maxLength={5}
          disabled={disabled}
          aria-label={rest['aria-label']}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? errorId : undefined}
          value={draft}
          onChange={(e) => {
            const el = e.target;
            const atEnd = el.selectionStart === null || el.selectionStart >= el.value.length;
            setDraft(maskTime(draft, el.value, atEnd));
            setBad(false);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
          className={`min-w-0 flex-1 bg-transparent tabular-nums outline-none ${bad ? 'text-red-600' : ''}`}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          aria-label={`${pickerTitle}: mở bảng chọn giờ`}
          className="-my-2 -mr-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center text-slate-500 hover:text-slate-600 disabled:cursor-not-allowed"
        >
          <Clock size={16} aria-hidden="true" />
        </button>
      </span>
      {bad && (
        <span id={errorId} className="mt-0.5 block text-xs font-medium text-red-600">
          Giờ 00–23, phút 00–59 (vd 18:30)
        </span>
      )}
      {open && (
        <TimePicker
          title={pickerTitle}
          value={value}
          onClose={() => setOpen(false)}
          onPick={(v) => {
            // Reset the text too: picking the SAME time as before would not re-sync it.
            setDraft(v);
            setBad(false);
            if (v !== value) onChange(v);
            onValidityChange?.(true); // the drum only gives valid times
            setOpen(false);
          }}
        />
      )}
    </span>
  );
}

function TimePicker({
  title,
  value,
  onPick,
  onClose,
}: {
  title: string;
  value: string;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const desktop = useMediaQuery(LG_QUERY);
  // Start from the field's time, or "now" in Vietnam when it is empty.
  const start =
    splitTime(value) ??
    (() => {
      const now = vietnamMinutes(new Date());
      return { h: Math.floor(now / 60), m: now % 60 };
    })();
  const [h, setH] = useState(start.h);
  const [m, setM] = useState(start.m);

  const body = (
    <div className="space-y-3">
      <p
        aria-live="polite"
        data-testid="picked-time"
        className="text-center text-4xl font-bold text-slate-800 tabular-nums"
      >
        {formatTime(h, m)}
      </p>
      <div className="flex items-center justify-center gap-2">
        <Drum label="Giờ" count={24} value={h} onChange={setH} />
        <span aria-hidden="true" className="text-2xl font-bold text-slate-500">
          :
        </span>
        <Drum label="Phút" count={60} value={m} onChange={setM} />
      </div>
      <div className="flex gap-2 pt-1">
        {value && (
          <Button variant="ghost" className="min-h-12 flex-1" onClick={() => onPick('')}>
            Xóa giờ
          </Button>
        )}
        <Button className="min-h-12 flex-[2]" onClick={() => onPick(formatTime(h, m))}>
          Xong
        </Button>
      </div>
    </div>
  );

  return desktop ? (
    <Dialog open onClose={onClose} title={title} size="sm:max-w-sm">
      {body}
    </Dialog>
  ) : (
    <Sheet open onClose={onClose} title={title} size="sm:max-w-sm">
      {body}
    </Sheet>
  );
}

/**
 * One drum column. Real browser scrolling with scroll-snap (momentum on touch and wheel
 * come from the browser — no simulated physics); the settled row is read after the scroll
 * goes quiet. Tapping a number scrolls it into the middle band; arrow keys step by one.
 */
function Drum({
  label,
  count,
  value,
  onChange,
}: {
  label: string;
  count: number;
  value: number;
  onChange: (v: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const idBase = useId();
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Open on the current value, without animation.
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = value * ROW;
    // Only on mount: later the scroll position IS the value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => clearTimeout(settle.current), []);

  const scrollToIndex = (i: number, smooth: boolean) => {
    const el = ref.current;
    if (!el) return;
    if (typeof el.scrollTo === 'function')
      el.scrollTo({ top: i * ROW, behavior: smooth ? 'smooth' : 'auto' });
    else el.scrollTop = i * ROW;
  };
  const choose = (i: number, smooth = true) => {
    const v = Math.min(count - 1, Math.max(0, i));
    onChange(v);
    scrollToIndex(v, smooth);
  };

  return (
    <div className="relative w-20">
      {/* Middle band = the chosen row. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-btn border-y-2 border-brand-500 bg-brand-50"
      />
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        aria-activedescendant={`${idBase}-${value}`}
        tabIndex={0}
        data-testid={`drum-${label}`}
        onScroll={() => {
          clearTimeout(settle.current);
          settle.current = setTimeout(() => {
            const el = ref.current;
            if (!el) return;
            const i = nearestIndex(el.scrollTop, ROW, count);
            if (i !== value) onChange(i);
          }, SETTLE_MS);
        }}
        onKeyDown={(e) => {
          const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
          if (step) {
            e.preventDefault();
            choose(value + step);
          } else if (e.key === 'Home' || e.key === 'End') {
            e.preventDefault();
            choose(e.key === 'Home' ? 0 : count - 1);
          }
        }}
        className="scrollbar-none relative h-[220px] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-btn outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <div className="py-[88px]">
          {Array.from({ length: count }, (_, i) => (
            <div
              key={i}
              id={`${idBase}-${i}`}
              role="option"
              aria-selected={i === value}
              onClick={() => choose(i)}
              className={`flex h-11 cursor-pointer snap-center items-center justify-center text-2xl tabular-nums select-none ${
                i === value ? 'font-bold text-brand-800' : 'text-slate-500'
              }`}
            >
              {String(i).padStart(2, '0')}
            </div>
          ))}
        </div>
      </div>
      {/* Fade top / bottom — the cylinder look. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent"
      />
    </div>
  );
}
