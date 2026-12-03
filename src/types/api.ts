export type HealthResponse = { ok: true; time: string } | { ok: false; error: string };

import type { Place } from './trip';

/**
 * /api/geo/resolve. `url` is the Google Maps URL behind the link (coordinates in it are
 * parsed by the client). Issue #2 — a link that only names the place (`?q=<name, address>`):
 * `place` when the Worker located it with confidence, otherwise `candidates` to choose from
 * (possibly empty) and `query`, the place's name from the link.
 */
export type GeoResolveResponse =
  { url: string; place?: Place; candidates?: Place[]; query?: string } | { error: string };
