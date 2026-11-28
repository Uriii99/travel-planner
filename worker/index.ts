import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';
import { isGoogleMapsUrl, isShortMapsUrl } from '../src/lib/maps';
import type { GeoResolveResponse, HealthResponse } from '../src/types/api';

const MAX_REDIRECTS = 3;
const resolveQuery = z.object({ url: z.string().max(500).refine(isShortMapsUrl) });

const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.use(
  secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  }),
);
app.use(async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex, nofollow');
});

app.get('/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1 FROM trips LIMIT 1').first();
    return c.json<HealthResponse>({ ok: true, time: new Date().toISOString() });
  } catch (err) {
    console.error('health check failed', err);
    return c.json<HealthResponse>({ ok: false, error: 'Database unavailable' }, 500);
  }
});

/**
 * Expand a maps.app.goo.gl short link (browsers can't follow it cross-origin).
 * Only short-link hosts are fetched and only a Google Maps URL is returned, so this can't
 * be used as a generic proxy.
 */
app.get('/geo/resolve', async (c) => {
  const parsed = resolveQuery.safeParse({ url: c.req.query('url') });
  if (!parsed.success) return c.json<GeoResolveResponse>({ error: 'Invalid short link' }, 400);
  let url = parsed.data.url;
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    const res = await fetch(url, { redirect: 'manual' });
    await res.body?.cancel();
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) break;
    const next = new URL(location, url).toString();
    if (isGoogleMapsUrl(next)) return c.json<GeoResolveResponse>({ url: next });
    if (!isShortMapsUrl(next)) break;
    url = next;
  }
  return c.json<GeoResolveResponse>({ error: 'Could not resolve link' }, 422);
});

app.notFound((c) => c.json({ error: 'Not found' }, 404));

app.onError((err, c) => {
  console.error('unhandled error', err);
  return c.json({ error: 'Internal error' }, 500);
});

export default app;
