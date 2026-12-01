/** True when a line-clamped / single-line box cuts its text (issue #20). */
export function isClamped(el: HTMLElement): boolean {
  return el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
}

/**
 * Whether an activity card has more to show than its one-line preview: the preview is
 * cut, or there is a journal the preview does not show (the preview is the note when
 * both exist). Issue #20 — "Xem thêm" must never reopen exactly what is already visible.
 */
export function hasHiddenMore(
  a: { note?: string; journal?: string },
  previewCut: boolean,
): boolean {
  if (!a.note && !a.journal) return false;
  if (a.note && a.journal) return true;
  return previewCut;
}
