import { CalendarDays } from 'lucide-react';
import { useRef, useState } from 'react';
import { formatDateVi, isValidDate, parseDateVi, weekdayVi } from '../lib/dates';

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

/**
 * Date field that always reads dd/mm/yyyy. A native `<input type="date">` shows the
 * BROWSER's locale (mm/dd/yyyy on an English Chrome), so the same day looked different
 * from screen to screen. Here the text is ours; the native picker is still available
 * from the calendar button (showPicker), so mobile users keep their date wheel.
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
    const el = picker.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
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
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
          className={`min-w-0 flex-1 bg-transparent outline-none ${bad ? 'text-red-600' : ''}`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Chọn ngày trên lịch"
          onClick={openPicker}
          className="shrink-0 pl-1 text-slate-500 hover:text-slate-600"
        >
          <CalendarDays size={15} />
        </button>
        {/* Native picker only — never shown, so its locale format never appears. */}
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          min={min}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="pointer-events-none absolute right-0 bottom-0 h-0 w-0 opacity-0"
        />
      </span>
      {showWeekday && value && isValidDate(value) && (
        <span className="shrink-0 text-xs text-slate-500">{weekdayVi(value)}</span>
      )}
    </span>
  );
}
