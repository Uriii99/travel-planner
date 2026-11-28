export type HealthResponse =
  { ok: true; db: 'ok'; trips: number; time: string } | { ok: false; error: string };
