import { CalendarDays } from 'lucide-react';
import { type MouseEvent, useState } from 'react';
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

  const openPicker = (e: MouseEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    // Touch: the tap itself opens the native picker. No showPicker() support: leave the
    // browser's own click alone.
    if (!finePointer() || typeof el.showPicker !== 'function') return;
    // A browser that opens its picker on click by itself (Firefox) must not get a second
    // open from showPicker() in the same click — that toggles it shut (PR #60 review).
    e.preventDefault();
    try {
      el.showPicker();
    } catch {
      // not allowed here (e.g. inside a cross-origin frame): nothing more to do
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
        {/* ml-6: the 44 px picker below covers the icon, the field's right padding (6 px in
            the tightest use) and this gap — never the typed text, so a tap at the end of
            the date still places the caret (PR #60 review). */}
        <CalendarDays size={15} aria-hidden="true" className="ml-6 shrink-0 text-slate-500" />
        {/* The native picker, invisible ON TOP of the icon: its locale text never shows.
            44 px wide and the field's full height, but never outside the field's own box —
            in tightly stacked rows it would catch the next row's taps (PR #60 review).
            text-base: iOS zooms the page into any focused field under 16px. */}
        <input
          type="date"
          tabIndex={-1}
          aria-label="Chọn ngày trên lịch"
          value={value}
          min={min}
          onClick={openPicker}
          // Keys never edit its hidden segments (focused after a click, then Esc + typing
          // would save a date nobody saw): the text field is where dates are typed. Enter /
          // Space open the picker — a screen reader user reaching it can still use it.
          onKeyDown={(e) => {
            if (e.key === 'Tab' || e.key === 'Escape') return;
            e.preventDefault();
            if (e.key !== 'Enter' && e.key !== ' ') return;
            try {
              e.currentTarget.showPicker?.();
            } catch {
              // not allowed here: the text field still takes the date
            }
          }}
          onChange={(e) => {
            const picked = e.target.value;
            if (!picked) return;
            // iOS's wheel ignores `min`: the same rule as typing (PR #60 review) — shown in
            // red, never saved.
            if (min && picked < min) {
              setDraft(formatDateVi(picked));
              setBad(true);
              return;
            }
            onChange(picked);
          }}
          className="absolute inset-y-0 right-0 w-11 cursor-pointer text-base opacity-0"
        />
      </span>
      {showWeekday && value && isValidDate(value) && (
        <span className="shrink-0 text-xs text-slate-500">{weekdayVi(value)}</span>
      )}
    </span>
  );
}
