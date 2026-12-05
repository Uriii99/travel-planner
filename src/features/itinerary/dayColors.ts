/**
 * Wanderlog-style day colours (GĐ 8 UI-3, decision 1b): one colour per day — day tabs,
 * number badges, table, map markers and the route line all share it, repeating after 4
 * days. Status is NEVER carried by this colour (done = ✓, skipped = dimmed + "Bỏ qua").
 * UI-4 colour revision: the violet day-5 was the only hue outside the coastal palette —
 * four hues suffice because every dot/marker always carries the day number anyway.
 */

/**
 * Static class strings so Tailwind can see them — dynamic class names would not compile.
 * `bg-(--color-day-N)` is the Tailwind v4 shorthand for the CSS variable (no inline style,
 * CSP stays clean).
 */
const DAY_BG = [
  'bg-(--color-day-1)',
  'bg-(--color-day-2)',
  'bg-(--color-day-3)',
  'bg-(--color-day-4)',
] as const;

/** Background class for the day number/marker of day `dayIndex` (0-based; day 5 wraps to 1). */
export const dayBgCls = (dayIndex: number) => DAY_BG[dayIndex % 4];

/** Outline + text in the day colour — the skipped dot (white disc, struck number). */
const DAY_OUTLINE = [
  'border-(--color-day-1) text-(--color-day-1)',
  'border-(--color-day-2) text-(--color-day-2)',
  'border-(--color-day-3) text-(--color-day-3)',
  'border-(--color-day-4) text-(--color-day-4)',
] as const;

export const dayOutlineCls = (dayIndex: number) => DAY_OUTLINE[dayIndex % 4];

/**
 * Hex mirror of --color-day-1..4 in src/index.css for the pieces that cannot read CSS
 * variables (MapLibre's line-color paint property). Kept honest by a test that parses
 * index.css and compares every entry — edit them together.
 */
export const DAY_COLORS = ['#1e7d82', '#c9402a', '#8a5f25', '#047857'] as const;

export const dayColorHex = (dayIndex: number) => DAY_COLORS[dayIndex % 4];
