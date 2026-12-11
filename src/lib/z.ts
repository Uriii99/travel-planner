/** Central z-index scale — one ordered list instead of scattered magic numbers, so the
 * next "X che mất Y" bug is visible in one file (review phase-3 1.2).
 * Order: card menu < docked bar < banners < sticky bars / bottom nav < header < FAB < toast
 * < modal. */
export const Z = {
  /** Trip map, inside the map box only (its own stacking context): the "Vị trí của tôi"
   *  button and the basemap status chip sit over the markers (z auto)… */
  mapControl: 2,
  /** …and an open place popup sits over those controls, so one opened near the top-right
   *  corner is never hidden under the location button (review phase-9). */
  mapPopup: 3,
  /** ⋯ menu on a trip card — only needs to beat the sibling cards below it. */
  cardMenu: 20,
  /** ⋯ menu on an activity card (F9) — same job as cardMenu one level down: beat the
   *  sibling activity cards below it, nothing more. */
  activityMenu: 20,
  /** Hành lý "add item" bar docked at the bottom (GĐ 6 UI-3) — over the list, but UNDER
   *  the conflict/invalid banners that share its spot: their buttons must stay tappable. */
  dockedBar: 30,
  /** Conflict + invalid-data banners: one shared stack (SyncBadge). */
  conflictBanner: 40,
  /** Tiny version in the bottom-left corner (desktop only) — overlaps no chrome, so it
   *  only needs to beat the page content scrolling under it. */
  versionStamp: 50,
  stickyBar: 900,
  /** Account menu dropping from the header (same value as before the constant: above the
   *  FAB and the page; it lives inside the header's own stacking context). */
  accountMenu: 1200,
  /** Trip tabs docked at the bottom on phones (GĐ 6 UI-1). */
  bottomNav: 900,
  header: 1000,
  /** Speed-dial scrim: dims the page (and the bottom nav) under the open dial,
   *  stays below the dial itself. */
  fabScrim: 1050,
  fab: 1100,
  /** "Có bản mới · Tải lại" (fix #23) — rare and must stay tappable: above the FAB and
   *  the conflict banners it may overlap, below toast and dialogs. */
  updatePrompt: 1150,
  /** "Đã … · Hoàn tác" — above the FAB, below dialogs. */
  toast: 1200,
  modal: 1300,
} as const;
