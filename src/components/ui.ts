/**
 * Shared class strings for primitives that are plain elements (spec §2.3). Full strings so
 * Tailwind can see them.
 */

/** "+ Chi tiêu" FAB inside a trip: just above the bottom tab bar (+ safe area) on phones. */
export const FAB_CLS =
  'fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] flex h-14 items-center gap-1.5 rounded-full bg-rose-600 px-5 font-semibold text-white shadow-lg active:bg-rose-700 lg:bottom-6';

/** Same FAB on screens without a bottom tab bar (trips list). */
export const FAB_FREE_CLS =
  'fixed right-3 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] flex h-14 items-center gap-1.5 rounded-full bg-rose-600 px-5 font-semibold text-white shadow-lg active:bg-rose-700 lg:bottom-6';
