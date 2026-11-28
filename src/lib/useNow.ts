import { useEffect, useState } from 'react';

/**
 * Ticking clock for the Today screen: re-renders every `stepMs` and immediately when
 * the app comes back from the background (visibilitychange) — a phone pulled out of
 * a pocket must show the correct minute at once, not after the next tick.
 */
export function useNow(stepMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    // Align to the minute boundary so the displayed clock flips at :00, not up to half a
    // minute late — then repeat on the step. (review phase-3, misc)
    let interval: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(
      () => {
        tick();
        interval = setInterval(tick, stepMs);
      },
      stepMs - (Date.now() % stepMs) + 50,
    );
    const timer = {
      clear: () => {
        clearTimeout(first);
        if (interval) clearInterval(interval);
      },
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', tick);
    return () => {
      timer.clear();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', tick);
    };
  }, [stepMs]);
  return now;
}
