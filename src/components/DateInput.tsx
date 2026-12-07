import { CalendarDays } from 'lucide-react';
import { useRef, useState } from 'react';
import { autoSlash, formatDateVi, isValidDate, parseDateVi, weekdayVi } from '../lib/dates';

type Props = {
  /** ISO "YYYY-MM-DD" or "" (no date). */
  value: string;
  onChange: (iso: string) => void;
  id?: string;
  'aria-label'?: string;
  className?: string;
  min?: string;
  /** Show "Thứ 7" after the date so day and weekday can be checked at a glance. */
  showWeekday?: boolean;
  /** Allow clearing the field (the value becomes ""). */
  allowEmpty?: boolean;
};

/** A mouse/trackpad: the only case where the script opens the picker (issue #57). */
const finePointer = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

/**
 * Date field that always reads dd/mm/yyyy. A native `<input type="date">` shows the
 * BROWSER's locale (mm/dd/yyyy on an English Chrome), so the same day looked different
 * from screen to screen. Here the text is ours; the native picker is still there for
 * the date wheel: an invisible `<input type="date">` laid OVER the calendar icon, so a
 * tap lands on the real input — iOS Safari opens its wheel only for a direct tap, never
 * for showPicker() on a hidden element (issue #57). With a mouse, showPicker() opens it
 * from anywhere on the icon (Chrome would otherwise only focus the hidden text).
 */
export function DateInput({
  value,
  onChange,
  id,
  className = '',
  min,
  showWeekday,
  allowEmpty,
  ...rest
}: Props) {
  const [draft, setDraft] = useState(formatDateVi(value));
  const [bad, setBad] = useState(false);
  const [seen, setSeen] = useState(value);
  const picker = useRef<HTMLInputElement>(null);

  // Follow outside changes (bulk "Gán ngày", the picker) — adjusted during render.
  if (seen !== value) {
    setSeen(value);
    setDraft(formatDateVi(value));
    setBad(false);
  }

  const commit = () => {
    if (!draft.trim()) {
      if (allowEmpty) onChange('');
      else setDraft(formatDateVi(value));
      setBad(false);
      return;
    }
    const iso = parseDateVi(draft);
    if (!iso || (min && iso < min)) {
      setBad(true);
      return;
    }
    setBad(false);
    setDraft(formatDateVi(iso));
    if (iso !== value) onChange(iso);
  };

  const openPicker = () => {
    if (!finePointer()) return; // touch: the tap itself opens the native picker
    try {
      picker.current?.showPicker();
    } catch {
      // not supported / not allowed: the click already focused the native input
    }
  };

  return (
    <span className="inline-flex w-full min-w-0 items-center gap-1">
      <span
        className={`relative flex min-w-0 flex-1 items-center focus-within:border-brand-500 ${className}`}
      >
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/yyyy"
          aria-label={rest['aria-label']}
          aria-invalid={bad || undefined}
          value={draft}
          onChange={(e) => {
            const el = e.target;
            setDraft(autoSlash(draft, el.value, el.selectionStart === el.value.length));
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
          className={`min-w-0 flex-1 bg-transparent outline-none ${bad ? 'text-red-600' : ''}`}
        />
        {/* 44×44 tap area; the negative margins keep the field its usual height. */}
        <span className="relative -my-3 -mr-1.5 flex h-11 w-11 shrink-0 items-center justify-end pr-1.5 text-slate-500 hover:text-slate-600">
          <CalendarDays size={15} aria-hidden="true" />
          {/* The native picker, invisible ON TOP of the icon: its locale text never shows.
              text-base: iOS zooms the page into any focused field under 16px. */}
          <input
            ref={picker}
            type="date"
            tabIndex={-1}
            aria-label="Chọn ngày trên lịch"
            value={value}
            min={min}
            onClick={openPicker}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
          />
        </span>
      </span>
      {showWeekday && value && isValidDate(value) && (
        <span className="shrink-0 text-xs text-slate-500">{weekdayVi(value)}</span>
      )}
    </span>
  );
}
