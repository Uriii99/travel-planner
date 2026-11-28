import { Hono } from 'hono';
import type { HealthResponse } from '../src/types/api';

const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.get('/health', async (c) => {
  try {
    const row = await c.env.DB.prepare('SELECT COUNT(*) AS trips FROM trips').first<{
      trips: number;
    }>();
    return c.json<HealthResponse>({
      ok: true,
      db: 'ok',
      trips: row?.trips ?? 0,
      time: new Date().toISOString(),
    });
  } catch (err) {
    console.error('health check failed', err);
    return c.json<HealthResponse>({ ok: false, error: 'Database unavailable' }, 500);
  }
});

app.notFound((c) => c.json({ error: 'Not found' }, 404));

export default app;
