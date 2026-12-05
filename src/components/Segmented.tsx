import type { ReactNode } from 'react';
import {
  SEGMENT_ITEM_ACTIVE_CLS,
  SEGMENT_ITEM_CLS,
  SEGMENT_ITEM_IDLE_CLS,
  SEGMENT_TRACK_CLS,
} from './ui';

/**
 * Segmented control — the iOS-style white thumb on a grey track (spec §2.3, UI-2). For
 * switching between VIEWS of the same thing (Thẻ/Bảng, Lịch trình/Bản đồ), never for
 * picking a value inside a form — that is the solid picker look (PICKER_* in ui.ts, F14).
 *
 * The track is a plain group: every thumb stays in the tab order (there are only ever
 * two or three), the active one carries aria-pressed.
 */
export function Segmented({
  label,
  className = '',
  children,
}: {
  /** Accessible name for the group — required, the control has no visible caption. */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className={`${SEGMENT_TRACK_CLS} ${className}`}>
      {children}
    </div>
  );
}

export function Segment({
  active,
  onClick,
  className = '',
  children,
}: {
  active: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`${SEGMENT_ITEM_CLS} ${active ? SEGMENT_ITEM_ACTIVE_CLS : SEGMENT_ITEM_IDLE_CLS} ${className}`}
    >
      {children}
    </button>
  );
}
