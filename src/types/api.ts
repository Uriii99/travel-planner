export type HealthResponse = { ok: true; time: string } | { ok: false; error: string };

import type { Place } from './trip';

/**
 * /api/geo/resolve. `url` is the Google Maps URL behind the link (coordinates in it are
 * parsed by the client). Issue #2 — a link that only names the place (`?q=<name, address>`):
 * `place` when the Worker located it with confidence, otherwise `candidates` to choose from
 * (possibly empty), `query` (the place's name in the link) and `address` (the rest of the
 * link's text, "44 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng"; may be empty — issue #59).
 */
export type GeoResolveResponse =
  | {
      url: string;
      place?: Place;
      candidates?: Place[];
      query?: string;
      address?: string;
      /** Some lookup went unanswered (Photon down/slow): an empty list is not final. */
      partial?: boolean;
    }
  | { error: string };
