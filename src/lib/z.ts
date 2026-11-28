/** Central z-index scale — one ordered list instead of scattered magic numbers, so the
 * next "X che mất Y" bug is visible in one file (review phase-3 1.2).
 * Order: conflict banner < sticky bars < header < FAB < modal. */
export const Z = {
  conflictBanner: 40,
  invalidBanner: 45,
  stickyBar: 900,
  header: 1000,
  fab: 1100,
  modal: 1300,
} as const;
