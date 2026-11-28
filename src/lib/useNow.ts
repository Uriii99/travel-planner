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
    const timer = setInterval(tick, stepMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', tick);
    };
  }, [stepMs]);
  return now;
}
