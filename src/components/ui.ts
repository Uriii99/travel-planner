/**
 * Shared class strings for primitives that are plain elements (spec §2.3). Full strings so
 * Tailwind can see them.
 */

/**
 * FAB look: aqua primary (not red — red means danger here), dark text for contrast.
 * Landscape PHONES (F19, height ≤ 480 px, max-lg only — desktop windows keep the full
 * size at any height, review UI-2): shrinks to h-10 so the floating layer stops eating
 * the short viewport — the bottom-sheet padding in TripPage shrinks with it.
 */
const FAB_LOOK =
  'flex h-14 items-center gap-1.5 rounded-full bg-brand-400 px-5 font-semibold text-brand-900 shadow-lg shadow-brand-900/25 outline-none hover:bg-brand-500 active:bg-brand-500 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 max-lg:[@media(max-height:480px)]:h-10 max-lg:[@media(max-height:480px)]:px-4';

/** "+ Chi tiêu" FAB inside a trip: just above the bottom tab bar (+ safe area) on phones. */
export const FAB_CLS = `fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:bottom-[calc(3.75rem+env(safe-area-inset-bottom))] lg:bottom-6 ${FAB_LOOK}`;

/** FAB lifted above the Hành lý tab's docked "add item" bar on phones (UI-3). */
export const FAB_HIGH_CLS = `fixed right-3 bottom-[calc(8.75rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:bottom-[calc(7.5rem+env(safe-area-inset-bottom))] lg:bottom-6 ${FAB_LOOK}`;

/** Same FAB on screens without a bottom tab bar (trips list). */
export const FAB_FREE_CLS = `fixed right-3 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] lg:bottom-6 ${FAB_LOOK}`;

/** Washi-tape strip across the top-right corner of a hero card (sand on sunset / sea):
 *  a hand-made touch instead of a gradient. Decorative — render with aria-hidden. The
 *  card must be a stacking context (HERO_*: `isolate`): -z-10 keeps the tape above the
 *  card colour but UNDER its text — a long plan name or amount stays readable (review). */
export const TAPE_CLS =
  'pointer-events-none absolute -top-1 -right-7 -z-10 h-6 w-32 rotate-[28deg] bg-accent-500/75 shadow-sm';

/** Hero card: a flat sunset-coral block (white text 4.9:1) — Hôm nay's "the trip is coming". */
export const HERO_AMBER_CLS =
  'relative isolate overflow-hidden rounded-card bg-accent-400 text-accent-950';
/** Hero card in deep sea — money summary (Chi tiêu). */
export const HERO_SEA_CLS = 'relative isolate overflow-hidden rounded-card bg-brand-700 text-white';

/** Standard resting card (F11): white on the paper, card radius, card shadow. */
export const CARD_CLS = 'rounded-card border border-slate-200 bg-white shadow-card';

/** Button variants (spec §2.3 `Button`). Plain strings stay usable on <a>/<label> too.
 *  Below `lg` every action button is at least 44 px tall (F6: primary actions on touch
 *  screens); desktop keeps the compact 36 px density. */
const BTN_BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-btn px-4 py-2 text-sm font-medium outline-none transition-colors duration-(--motion-fast) focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed max-lg:min-h-11';
export const btnPrimary = `${BTN_BASE} bg-brand-400 text-brand-900 hover:bg-brand-500 active:bg-brand-500 disabled:bg-slate-300`;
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

/**
 * The one canonical text field look (F11): every input/select/textarea that is not
 * visually special (icon padding, big money field) uses this. Radius follows the button
 * step — inputs are control surfaces, not cards.
 */
export const INPUT_CLS =
  'w-full rounded-btn border border-field bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

/**
 * Segmented control (view switcher — Thẻ/Bảng): iOS-style white thumb on a grey track.
 * This is the look for switching between VIEWS; picking one value out of many in a form
 * uses the solid picker style below instead (they answer different questions, review UI-2).
 * Use through <Segmented>/<Segment> in components/Segmented.tsx so aria-pressed is right.
 */
export const SEGMENT_TRACK_CLS = 'rounded-btn bg-slate-200/70 p-1';
export const SEGMENT_ITEM_CLS =
  'inline-flex items-center justify-center gap-1.5 rounded-chip px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40';
export const SEGMENT_ITEM_ACTIVE_CLS = 'bg-white font-medium shadow-sm';
export const SEGMENT_ITEM_IDLE_CLS = 'text-slate-500';

/**
 * The ONE "selected" look for pick-one-of-many value pickers (F14 — expense category,
 * payment method, booking type): a solid sea block. Before UI-2 the payment picker used
 * slate-700 while the category picker used brand-600 — two competing "selected" styles
 * in one dialog. Always pair with aria-pressed. Text size stays with the instance
 * (dense grids pick caption-sized labels) — the base carries no font-size on purpose.
 */
export const PICKER_ITEM_CLS =
  'rounded-btn border font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40';
export const PICKER_ITEM_ACTIVE_CLS = 'border-brand-600 bg-brand-400 text-brand-900';
export const PICKER_ITEM_IDLE_CLS = 'border-field bg-white text-slate-600 active:bg-slate-100';

/**
 * One menu-item look (F11, review UI-2): every role="menuitem" row across popover menus
 * (account menu, trip card menu …) shares layout/radius/padding/typography/focus ring.
 * Alignment stays with the instance (`items-center` / `items-start`); the hover colour
 * comes from MENU_ITEM_TONE so a danger row can never keep the slate hover underneath
 * (review UI-2 round 3 — "Xóa kế hoạch" in the card menu hovered grey). The ring matches
 * BTN_BASE / PICKER_ITEM_CLS so keyboard users see where they are inside a menu.
 */
export const MENU_ITEM_CLS =
  'flex w-full gap-2 rounded-btn px-3 py-2.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40';

/** Hover tones for menu rows — exactly one per item. Text colour stays with the instance. */
export const MENU_ITEM_TONE = {
  default: 'hover:bg-slate-50',
  danger: 'hover:bg-red-50',
} as const;

/**
 * menuItemCls(tone) — the ONLY way to build a menuitem's classes (GĐ 8 UI-3, decision 1d):
 * the tone always comes from MENU_ITEM_TONE through this helper, never hand-spliced, so a
 * danger row can never end up with the slate hover underneath again. Alignment and text
 * colour still join per instance (`${menuItemCls('danger')} items-center text-red-600`).
 */
export const menuItemCls = (tone: keyof typeof MENU_ITEM_TONE) =>
  `${MENU_ITEM_CLS} ${MENU_ITEM_TONE[tone]}`;

/** pickerCls(true/false) — the full picker button classes for the two states. */
export const pickerCls = (active: boolean) =>
  `${PICKER_ITEM_CLS} ${active ? PICKER_ITEM_ACTIVE_CLS : PICKER_ITEM_IDLE_CLS}`;
