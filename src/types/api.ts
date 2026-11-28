export type HealthResponse = { ok: true; time: string } | { ok: false; error: string };

export type GeoResolveResponse = { url: string } | { error: string };
