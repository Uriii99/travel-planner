/** Central z-index scale — one ordered list instead of scattered magic numbers, so the
 * next "X che mất Y" bug is visible in one file (review phase-3 1.2).
 * Order: card menu < banners < sticky bars / bottom nav < header < FAB < toast < modal. */
export const Z = {
  /** ⋯ menu on a trip card — only needs to beat the sibling cards below it. */
  cardMenu: 20,
  conflictBanner: 40,
  invalidBanner: 45,
  stickyBar: 900,
  /** Trip tabs docked at the bottom on phones (GĐ 6 UI-1). */
  bottomNav: 900,
  header: 1000,
  fab: 1100,
  /** "Đã … · Hoàn tác" — above the FAB, below dialogs. */
  toast: 1200,
  modal: 1300,
} as const;
