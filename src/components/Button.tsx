import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';
import { BUTTON_CLS, type ButtonVariant } from './ui';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** Shows a spinner, keeps the label (so the width does not jump) and blocks a 2nd tap. */
  loading?: boolean;
};

/**
 * Button primitive (spec §2.3, §1.6): primary / secondary / ghost / danger, a visible
 * keyboard focus ring, and a loading state. Defaults to type="button" so a button inside
 * a <form> never submits by accident.
 */
export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}: Props) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${BUTTON_CLS[variant]} ${className}`}
    >
      {loading && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
