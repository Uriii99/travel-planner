import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { HealthResponse } from '../src/types/api';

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

app.notFound((c) => c.json({ error: 'Not found' }, 404));

app.onError((err, c) => {
  console.error('unhandled error', err);
  return c.json({ error: 'Internal error' }, 500);
});

export default app;
