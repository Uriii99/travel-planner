import { CalendarDays } from 'lucide-react';
import { type MouseEvent, useEffect, useId, useRef, useState } from 'react';
import { autoSlash, formatDateVi, isValidDate, parseDateVi, weekdayVi } from '../lib/dates';

const FORMAT_HINT = 'Ngày dạng dd/mm/yyyy (vd 14/12/2026)';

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
  /**
   * Told whether the field holds a date that can be saved: false after leaving it with a
   * text that is not a date (or a date before `min`), true once it is valid again. The form
   * must not save meanwhile — otherwise the OLD value is saved and the message vanishes
   * with the dialog (#71). Use `useTimeFields` (lib/useTimeFields.ts), as for TimeInput.
   */
  onValidityChange?: (valid: boolean) => void;
};

/**
 * Desktop Chromium or Firefox with a mouse/trackpad: the cases where the script opens the
 * picker. There a click on the date text only focuses it (the picker opens from the
 * browser's own small calendar button — clipped or not under the cursor in our 44 px
 * input; Firefox 109+ too, PR #60 review). Everywhere else the browser opens it from the
 * click itself — touch (issue #57), Safari incl. an iPad with a trackpad — and a second
 * open from showPicker() would toggle it shut or do nothing, so the click is left alone
 * (PR #60 review). Told by the user agent: `userAgentData` exists only on HTTPS, and the
 * app is also opened over plain http on the LAN. No word boundary: "HeadlessChrome/"
 * (Playwright) is Chromium too. Chrome/Edge/Firefox on iOS are WebKit and say "CriOS/" /
 * "EdgiOS/" / "FxiOS/", so they do not match.
 */
const scriptOpensPicker = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(pointer: fine)').matches &&
  /(Chrome|Chromium|Edg|Firefox)\//.test(navigator.userAgent) &&
  // Android Chrome opens its picker from the click itself, mouse or not (DeX, a tablet
  // with a mouse): showPicker() on top would be the double open (PR #60 review).
  !/Android/.test(navigator.userAgent);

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
  onValidityChange,
  ...rest
}: Props) {
  const [draft, setDraft] = useState(formatDateVi(value));
  const [bad, setBad] = useState(false);
  const [err, setErr] = useState('');
  const errorId = useId();
  const [seen, setSeen] = useState(value);
  // The draft as autoSlash built it from digits typed one by one (a phone's keypad), or
  // null. Only while the draft is exactly that text may a pre-1900 day-first reading be
  // keypad ISO ("20/11/1225" → 2011-12-25); a "/" the user typed or pasted, or our own
  // formatting, means day first — such a year shows red instead (PR #60 review).
  const autoText = useRef<string | null>(null);

  // Follow outside changes (bulk "Gán ngày", the picker) — adjusted during render.
  if (seen !== value) {
    setSeen(value);
    setDraft(formatDateVi(value));
    setBad(false);
    setErr('');
  }
  // A new value (picker, "Gán ngày", a date dragged by another field) is a valid one.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onValidityChange?.(true), [value]);
  // A new `min` (say the start date moved) can make the typed date valid again: recheck it.
  useEffect(() => {
    if (!bad) return;
    const iso = parseDateVi(draft, autoText.current === draft);
    if (!iso) return;
    if (min && iso < min) setErr(`Ngày phải từ ${formatDateVi(min)} trở đi`);
    else {
      setBad(false);
      setErr('');
      setDraft(formatDateVi(iso));
      onValidityChange?.(true);
      if (iso !== value) onChange(iso);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [min]);

  const commit = () => {
    if (!draft.trim()) {
      if (allowEmpty) onChange('');
      else setDraft(formatDateVi(value));
      setBad(false);
      setErr('');
      onValidityChange?.(true);
      return;
    }
    const iso = parseDateVi(draft, autoText.current === draft);
    if (!iso || (min && iso < min)) {
      setBad(true);
      setErr(iso ? `Ngày phải từ ${formatDateVi(min ?? '')} trở đi` : FORMAT_HINT);
      onValidityChange?.(false);
      return;
    }
    setBad(false);
    setErr('');
    onValidityChange?.(true);
    setDraft(formatDateVi(iso));
    if (iso !== value) onChange(iso);
  };

  // Decided once per render and used by BOTH the hidden indicator and openPicker: read
  // again at click time, a 2-in-1 folded into tablet mode would have the indicator hidden
  // AND no showPicker() — nothing left to open the picker (PR #60 review).
  const scriptOpens = scriptOpensPicker();

  const openPicker = (e: MouseEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    // Never preventDefault: if showPicker() is refused (cross-origin frame…), the click
    // still focuses the field as usual instead of being swallowed (PR #60 review).
    if (!scriptOpens || typeof el.showPicker !== 'function') return;
    try {
      el.showPicker();
    } catch {
      // not allowed here: the browser's own click handling stands
    }
  };

  // A wheel date below `min` is shown in red while the picker is open, but never saved.
  // When the picker closes (blur) the field goes back to the saved date — never a red
  // date on screen that a "Lưu" would silently not save (PR #60 review). Opening it again
  // does the same: the picker snaps back to `value`, so re-picking that day fires nothing.
  const rejectedPick = useRef(false);
  // Closed on a date below `min`: back to the saved date, and say why — never a silent
  // undo that looks like a broken picker (PR #60 review). Gone at the next interaction.
  const [minNote, setMinNote] = useState(false);
  const dropRejectedPick = (closing: boolean) => {
    if (!rejectedPick.current) return;
    rejectedPick.current = false;
    setDraft(formatDateVi(value));
    setBad(false);
    setErr('');
    onValidityChange?.(true);
    setMinNote(closing);
  };

  return (
    <span className="inline-flex w-full min-w-0 flex-wrap items-center gap-1">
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
          aria-describedby={bad && err ? errorId : undefined}
          value={draft}
          onChange={(e) => {
            const el = e.target;
            rejectedPick.current = false; // typing now: the text is the user's own
            setMinNote(false);
            setErr('');
            const raw = el.value;
            const atEnd = el.selectionStart === raw.length;
            const next = autoSlash(draft, raw, atEnd);
            // Still all ours: a digit added at the end, or deleting from the end.
            const digitAdded =
              atEnd && raw.length === draft.length + 1 && raw.startsWith(draft) && /\d$/.test(raw);
            const stillAuto = autoText.current === draft && (digitAdded || draft.startsWith(raw));
            autoText.current = !/[/.-]/.test(raw) || stillAuto ? next : null;
            setDraft(next);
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
          onFocus={() => {
            setMinNote(false);
            dropRejectedPick(false);
          }}
          onBlur={() => dropRejectedPick(true)}
          // Keys never edit its hidden segments (focused after a click, then Esc + typing
          // would save a date nobody saw): the text field is where dates are typed. Enter /
          // Space open the picker — a screen reader user reaching it can still use it.
          onKeyDown={(e) => {
            if (e.key === 'Tab' || e.key === 'Escape') return;
            // Browser shortcuts (Ctrl+F, F5, Alt+←…) are not edits: let them through.
            if (e.ctrlKey || e.metaKey || e.altKey || /^F\d{1,2}$/.test(e.key)) return;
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
              rejectedPick.current = true;
              return;
            }
            rejectedPick.current = false;
            setMinNote(false);
            onChange(picked);
          }}
          // Chromium + mouse: no native indicator — Chrome would open the picker from it AND
          // openPicker would call showPicker() in the same click (PR #60 review), so the
          // script is the only opener. Chromium on a touch screen (Windows tablet mode,
          // ChromeOS; Android tablets may say "desktop" too) gets no showPicker(): there the
          // indicator is stretched over the whole input, so a tap anywhere on it opens the
          // picker natively — once (PR #60 review).
          className={`absolute inset-y-0 right-0 w-11 cursor-pointer text-base opacity-0 ${
            scriptOpens
              ? '[&::-webkit-calendar-picker-indicator]:hidden'
              : '[&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-auto [&::-webkit-calendar-picker-indicator]:w-auto'
          }`}
        />
      </span>
      {showWeekday && value && isValidDate(value) && (
        <span className="shrink-0 text-xs text-slate-500">{weekdayVi(value)}</span>
      )}
      {minNote && min && (
        <span role="alert" className="basis-full text-xs text-red-600">
          Ngày phải từ {formatDateVi(min)} trở đi
        </span>
      )}
      {bad && err && (
        // role="alert": shown on blur, when focus has already moved on — announce it then,
        // like the min note above (review PR #75).
        <span id={errorId} role="alert" className="basis-full text-xs font-medium text-red-600">
          {err}
        </span>
      )}
    </span>
  );
}
