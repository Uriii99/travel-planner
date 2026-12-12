/**
 * GĐ 6 UI-3: Expense gained an optional `source: 'import'` (the "từ file" label). The change
 * is additive — trips stored before it (no field) must still validate and round-trip, the
 * new value must be kept, and anything else in that slot is still rejected.
 */
import { describe, expect, it } from 'vitest';
import app from './index';
import { tripSchema } from '../src/types/tripSchema';
import { testEnv } from './testutil';
import { DATA_VERSION } from '../src/types/dataVersion';

const SECRET = 'test-session-secret-32-bytes-long!';
const INVITE = 'test-invite-code';
const PASSWORD = 'mat-khau-that-la-dai-123';
const headers = {
  origin: 'https://example.com',
  host: 'example.com',
  'x-data-version': String(DATA_VERSION),
};

const expense = (over: object = {}) => ({
  id: 'e1',
  date: '2026-12-18',
  amount: 150000,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-11-28T00:00:00.000Z',
  ...over,
});
const trip = (expenses: object[]) => ({
  id: 'trip-src',
  name: 'Đà Lạt 3N2Đ',
  startDate: '2026-12-18',
  endDate: '2026-12-20',
  days: [],
  bookings: [],
  expenses,
  checklist: [],
  version: 1,
  updatedAt: '2026-11-28T00:00:00.000Z',
});

describe('expense source (additive schema change)', () => {
  it('schema: old expenses without source stay valid; only "import" is accepted', () => {
    expect(tripSchema.safeParse(trip([expense()])).success).toBe(true);
    expect(tripSchema.safeParse(trip([expense({ source: 'import' })])).success).toBe(true);
    expect(tripSchema.safeParse(trip([expense({ source: 'ocr' })])).success).toBe(false);
  });

  it('worker: a pre-UI-3 trip and a trip with an imported expense both round-trip', async () => {
    const e = testEnv({ INVITE_CODE: INVITE, SESSION_SECRET: SECRET });
    const reg = await app.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: 'alice', password: PASSWORD, code: INVITE }),
      },
      e,
    );
    expect(reg.status).toBe(201);
    const auth = { ...headers, cookie: reg.headers.get('set-cookie')!.split(';')[0]! };

    // Stored before UI-3: no `source` anywhere.
    const put1 = await app.request(
      '/api/trips/trip-src',
      { method: 'PUT', headers: auth, body: JSON.stringify(trip([expense()])) },
      e,
    );
    expect(put1.status).toBe(201);

    // Next edit adds an imported expense next to the old one.
    const v2 = { ...trip([expense(), expense({ id: 'e2', source: 'import' })]), version: 1 };
    const put2 = await app.request(
      '/api/trips/trip-src',
      { method: 'PUT', headers: auth, body: JSON.stringify(v2) },
      e,
    );
    expect(put2.status).toBe(200);

    const got = await app.request('/api/trips/trip-src', { headers: auth }, e);
    expect(got.status).toBe(200);
    const body = (await got.json()) as { trip: { expenses: { id: string; source?: string }[] } };
    expect(body.trip.expenses.find((x) => x.id === 'e1')!.source).toBeUndefined();
    expect(body.trip.expenses.find((x) => x.id === 'e2')!.source).toBe('import');
  }, 20_000);
});
