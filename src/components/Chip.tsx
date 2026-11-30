import type { ReactNode } from 'react';
import { CHIP_TONE, type ChipTone } from './ui';

/**
 * Small rounded label (spec §2.3): category, status, "từ file". The colour is never the
 * only signal — a chip always carries text.
 */
export function Chip({
  tone = 'slate',
  className = '',
  children,
}: {
  tone?: ChipTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${CHIP_TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
