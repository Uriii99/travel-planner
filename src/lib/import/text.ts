/** Lower-case, no Vietnamese diacritics, single spaces — for matching headers/keywords. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Like fold() but keeps every character position (no trimming/collapsing), so a match
 * on the folded string can be sliced back out of the original. Input must be NFC: each
 * precomposed Vietnamese letter folds to exactly one character.
 */
export const foldKeep = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

/** Trim and collapse inner whitespace (keeps diacritics and case). */
export const clean = (s: string | undefined | null): string =>
  (s ?? '').replace(/[\u00a0\s]+/g, ' ').trim();

/** Like clean() but keeps line breaks (a note cell listing dishes or prices, one per line). */
export const cleanLines = (s: string | undefined | null): string =>
  (s ?? '')
    .split(/\r?\n/)
    .map((l) => clean(l))
    .filter(Boolean)
    .join('\n');

/** Strip a leading bullet/numbering: "- ", "* ", "• ", "+ ", "1. ", "2) ". */
export const stripBullet = (s: string): string =>
  s.replace(/^\s*(?:[-*•+–—]|\d{1,2}[.)])\s+/, '').trim();

/** Cut to `max` characters; reports whether it had to. */
export function cap(s: string, max: number): { value: string; cut: boolean } {
  return s.length > max ? { value: s.slice(0, max), cut: true } : { value: s, cut: false };
}
