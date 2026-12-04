/**
 * Shared class strings for primitives that are plain elements (spec §2.3). Full strings so
 * Tailwind can see them.
 */

/** FAB look: amber accent (not red — red means danger here), dark text for contrast. */
const FAB_LOOK =
  'flex h-14 items-center gap-1.5 rounded-full bg-accent-400 px-5 font-semibold text-accent-950 shadow-lg shadow-accent-900/25 outline-none hover:bg-accent-300 active:bg-accent-500 focus-visible:ring-2 focus-visible:ring-accent-600 focus-visible:ring-offset-2';

/** "+ Chi tiêu" FAB inside a trip: just above the bottom tab bar (+ safe area) on phones. */
export const FAB_CLS = `fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 ${FAB_LOOK}`;

/** FAB lifted above the Hành lý tab's docked "add item" bar on phones (UI-3). */
export const FAB_HIGH_CLS = `fixed right-3 bottom-[calc(8.75rem+env(safe-area-inset-bottom))] lg:bottom-6 ${FAB_LOOK}`;

/** Same FAB on screens without a bottom tab bar (trips list). */
export const FAB_FREE_CLS = `fixed right-3 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] lg:bottom-6 ${FAB_LOOK}`;

/** Washi-tape strip across the top-right corner of a hero card (sand on sunset / sea):
 *  a hand-made touch instead of a gradient. Decorative — render with aria-hidden. The
 *  card must be a stacking context (HERO_*: `isolate`): -z-10 keeps the tape above the
 *  card colour but UNDER its text — a long plan name or amount stays readable (review). */
export const TAPE_CLS =
  'pointer-events-none absolute -top-1 -right-7 -z-10 h-6 w-32 rotate-[28deg] bg-accent-400/90 shadow-sm';

/** Hero card: a flat sunset-coral block (white text 4.9:1) — Hôm nay's "the trip is coming". */
export const HERO_TOMATO_CLS =
  'relative isolate overflow-hidden rounded-2xl bg-tomato-600 text-white';
/** Hero card in deep sea — money summary (Chi tiêu). */
export const HERO_SEA_CLS = 'relative isolate overflow-hidden rounded-2xl bg-brand-700 text-white';

/** Button variants (spec §2.3 `Button`). Plain strings stay usable on <a>/<label> too. */
const BTN_BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed';
export const btnPrimary = `${BTN_BASE} bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-700 disabled:bg-slate-300`;
export const btnSecondary = `${BTN_BASE} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50`;
export const btnGhost = `${BTN_BASE} text-brand-700 hover:bg-brand-50 active:bg-brand-100 disabled:opacity-50`;
export const btnDanger = `${BTN_BASE} bg-red-600 text-white hover:bg-red-700 active:bg-red-700 disabled:opacity-50`;

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export const BUTTON_CLS: Record<ButtonVariant, string> = {
  primary: btnPrimary,
  secondary: btnSecondary,
  ghost: btnGhost,
  danger: btnDanger,
};

/** Chip tones (spec §2.3 `Chip`): small rounded-full label, colour always paired with text. */
export type ChipTone = 'brand' | 'slate' | 'amber' | 'emerald' | 'red';
export const CHIP_TONE: Record<ChipTone, string> = {
  brand: 'bg-brand-50 text-brand-700',
  slate: 'bg-slate-100 text-slate-600',
  amber: 'bg-amber-50 text-amber-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-700',
};
