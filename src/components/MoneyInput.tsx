import { useId } from 'react';
import { formatVnd, readMoney } from '../lib/money';

/**
 * Money field (spec §2.3): free text in Vietnamese shorthand ("50k", "1tr2", "1tr5",
 * "2m", "1.500.000") with the parsed value shown live underneath ("= 1.500.000đ"), so a
 * mistyped amount is visible before saving. Controlled by the raw text; callers read the
 * number with `readMoney` (same parser, same ceiling).
 */
export function MoneyInput({
  id,
  value,
  onChange,
  onEnter,
  autoFocus,
  placeholder = 'vd 50k, 1tr5, 150.000',
  errorText = 'Chưa hiểu số tiền này — thử kiểu 50k, 1tr2, 150.000',
  className = '',
  large = false,
  ariaLabel,
  positive = false,
}: {
  id?: string;
  value: string;
  onChange: (raw: string) => void;
  onEnter?: () => void;
  autoFocus?: boolean;
  placeholder?: string;
  errorText?: string;
  className?: string;
  /** Big amount field of the quick expense form (bigger text + preview). */
  large?: boolean;
  ariaLabel?: string;
  /** 0đ is not a valid amount here (expense, budget). */
  positive?: boolean;
}) {
  const hintId = useId();
  const read = readMoney(value);
  const invalid = read.invalid || (positive && read.amount === 0);
  const amount = invalid ? null : read.amount;
  return (
    <>
      <input
        id={id}
        autoFocus={autoFocus}
        data-autofocus={autoFocus || undefined}
        aria-label={ariaLabel}
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={hintId}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        // `!`: the caller's border colour (border-slate-300, focus:border-brand-500) comes
        // later in the generated CSS and would otherwise win over the error border.
        className={`${className} tabular-nums ${invalid ? 'border-red-400!' : ''}`}
      />
      <p
        id={hintId}
        className={`mt-1 tabular-nums ${large ? 'min-h-5 text-sm' : 'min-h-4 text-xs'} ${
          invalid ? 'font-medium text-red-600' : 'text-emerald-700'
        }`}
      >
        {invalid ? errorText : amount !== null ? `= ${formatVnd(amount)}` : ''}
      </p>
    </>
  );
}
