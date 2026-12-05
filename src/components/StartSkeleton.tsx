/**
 * First load (T4, spec §3.2): the shape of the trips list — a header and three grey cards —
 * instead of a lone spinner, so a slow 3G start does not look frozen. `aria-busy` + a
 * visually hidden line keep it meaningful for screen readers. motion-safe: no pulsing for
 * people who asked for reduced motion (spec §1.5).
 */
export function StartSkeleton() {
  return (
    <div aria-busy="true" data-testid="start-skeleton" className="min-h-dvh bg-paper">
      <p role="status" className="sr-only">
        Đang tải dữ liệu…
      </p>
      {/* Gate for ANY route at startup (App.tsx) — a direct /trip/… link opens here before
          TripPage, so mirror its compact landscape-phone header or the page jumps 16 px. */}
      <div className="flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 max-lg:[@media(max-height:480px)]:h-10">
        <div className="h-6 w-6 rounded-full bg-slate-200" />
        <div className="h-4 w-40 rounded bg-slate-200 motion-safe:animate-pulse" />
      </div>
      <div className="mx-auto max-w-3xl space-y-3 px-4 py-5" aria-hidden="true">
        <div className="h-5 w-32 rounded bg-slate-200 motion-safe:animate-pulse" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2.5 rounded-card border border-slate-200 bg-white p-4">
            <div className="h-4 w-3/5 rounded bg-slate-200 motion-safe:animate-pulse" />
            <div className="h-3 w-2/5 rounded bg-slate-100 motion-safe:animate-pulse" />
            <div className="h-3 w-1/4 rounded bg-slate-100 motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
