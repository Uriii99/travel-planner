import { tripPath, type Route } from './router';
import { getTripPhase } from './tripPhase';

/**
 * S3 "Quay lại sau lâu thì về trang phù hợp" (ROADMAP "Kiểm soát phiên đăng nhập"): back
 * after more than this, a trip page left open days ago is not where the user wants to be.
 */
export const FRESH_START_AFTER_MS = 12 * 60 * 60 * 1000;

/** localStorage base key (namespaced per user with storageKey) of the last time the app
 *  was left (hidden / closed). */
export const LAST_ACTIVE_KEY = 'travel-planner:lastActiveAt';

/**
 * Where to go when the app comes back after an absence, or null to stay put.
 * Only a trip page is ever redirected (the list is already the start), and only after
 * FRESH_START_AFTER_MS: exactly one trip in progress → that trip (TripPage opens its
 * "Hôm nay" tab by itself), unless we are already on it; none or several → the list.
 */
export function freshStartPath(
  lastActiveAt: number | null,
  now: Date,
  route: Route,
  trips: readonly { id: string; startDate: string; endDate: string }[],
): string | null {
  if (lastActiveAt === null || !Number.isFinite(lastActiveAt)) return null;
  if (now.getTime() - lastActiveAt <= FRESH_START_AFTER_MS) return null;
  if (route.name !== 'trip') return null;
  const ongoing = trips.filter((t) => getTripPhase(t, now).phase === 'during');
  if (ongoing.length === 1) {
    const only = ongoing[0]!;
    return only.id === route.id ? null : tripPath(only.id);
  }
  return '/';
}
