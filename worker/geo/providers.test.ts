import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeD1 } from '../testutil';
import {
  type Clock,
  GOONG_DAILY_CAP,
  GOONG_MIN_MS,
  GOONG_MONTHLY_CAP,
  goongPlaces,
  VIETMAP_DAILY_CAP,
  VIETMAP_MIN_MS,
  vietmapPlaces,
} from './providers';

const signal = () => AbortSignal.timeout(5000);
const clock: Clock = { left: () => 5000, signal };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const withKeys = (): Parameters<typeof goongPlaces>[1] => ({
  DB: fakeD1(),
  VIETMAP_API_KEY: 'vm-key',
  GOONG_API_KEY: 'gg-key',
});

afterEach(() => vi.restoreAllMocks());

/** A D1 whose every statement fails (e.g. migration 0007 not applied yet). */
const brokenDb = () =>
  ({
    prepare: () => ({
      bind: () => ({
        run: async () => {
          throw new Error('no such table: geo_quota');
        },
      }),
    }),
    batch: async () => {
      throw new Error('no such table: geo_quota');
    },
  }) as unknown as D1Database;
const vnDay = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const usedBy = async (db: D1Database, provider: string, period: string) =>
  (
    await db
      .prepare('SELECT used FROM geo_quota WHERE provider = ? AND period = ?')
      .bind(provider, period)
      .first<{ used: number }>()
  )?.used ?? 0;
const used = async (db: D1Database, period: string) =>
  (
    await db
      .prepare('SELECT used FROM geo_quota WHERE provider = ? AND period = ?')
      .bind('goong', period)
      .first<{ used: number }>()
  )?.used ?? 0;

describe('vietmapPlaces', () => {
  it('no key → skipped, no network call', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await vietmapPlaces('x', { DB: fakeD1() }, clock)).toBe('skip');
    expect(f).not.toHaveBeenCalled();
  });

  it('search, then place of the top hit → one Place', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/search/v4')) return json([{ ref_id: 'r1' }, { ref_id: 'r2' }]);
      if (url.includes('/place/v4') && url.includes('refid=r1'))
        return json({
          name: '44 Khe Sanh',
          display: '44 Khe Sanh, Xuân Hương-Đà Lạt',
          lat: 11.9,
          lng: 108.4,
        });
      throw new Error(`unexpected ${url}`);
    });
    expect(await vietmapPlaces('44 Khe Sanh, Đà Lạt', withKeys(), clock)).toEqual([
      { name: '44 Khe Sanh', lat: 11.9, lng: 108.4, address: '44 Khe Sanh, Xuân Hương-Đà Lạt' },
    ]);
  });

  it('no hits → answered with nothing (not an outage)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([]));
    expect(await vietmapPlaces('nothing', withKeys(), clock)).toEqual([]);
  });

  it('HTTP error → not answered (null), so the next source is tried', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 503 }));
    expect(await vietmapPlaces('x', withKeys(), clock)).toBeNull();
  });

  it('a database failure: nothing can be counted, so nothing is sent (fail closed)', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await vietmapPlaces('x', { ...withKeys(), DB: brokenDb() }, clock)).toBe('busy');
    expect(f).not.toHaveBeenCalled();
  });

  it('a 200 that is not a list (Trial limit error object) → refused (busy), no crash (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ code: 'LIMIT', message: 'over' }));
    expect(await vietmapPlaces('x', withKeys(), clock)).toBe('busy');
  });

  it('a quota / key refusal (429, 401, 403) is busy, not an outage (review #92)', async () => {
    for (const status of [429, 401, 403]) {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status }));
      expect(await vietmapPlaces('x', withKeys(), clock)).toBe('busy');
      vi.restoreAllMocks();
    }
  });

  it('null items in the hits never crash (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).includes('/search/v4')
        ? json([null, { ref_id: 'r1' }])
        : json({ name: 'X', lat: '11.9', lng: 108.4 }),
    );
    expect(await vietmapPlaces('x', withKeys(), clock)).toEqual([
      { name: 'X', lat: 11.9, lng: 108.4, address: undefined },
    ]);
  });

  it('counts every request sent (search + place) (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).includes('/search/v4')
        ? json([{ ref_id: 'r1' }])
        : json({ lat: 11.94, lng: 108.44 }),
    );
    const env = withKeys();
    await vietmapPlaces('x', env, clock);
    const row = await (env.DB as D1Database)
      .prepare('SELECT used FROM geo_quota WHERE provider = ? AND period = ?')
      .bind('vietmap', vnDay())
      .first<{ used: number }>();
    expect(row?.used).toBe(2);
  });

  it('empty or non-numeric coordinates → no place, never (0, lng) or NaN (review #92)', async () => {
    for (const lat of ['', 'abc']) {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
        String(input).includes('/search/v4')
          ? json([{ ref_id: 'r1' }])
          : json({ name: 'X', lat, lng: '108.4' }),
      );
      expect(await vietmapPlaces('x', withKeys(), clock)).toEqual([]);
      vi.restoreAllMocks();
    }
  });

  it('a point outside Vietnam (a record with no geometry: 0,0) is never offered (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).includes('/search/v4')
        ? json([{ ref_id: 'r1' }])
        : json({ name: 'Win Villa', display: '44 Khe Sanh, Đà Lạt', lat: 0, lng: 0 }),
    );
    expect(await vietmapPlaces('x', withKeys(), clock)).toEqual([]);
  });

  it('a malformed place reply (not an object) is busy, not a real miss (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).includes('/search/v4') ? json([{ ref_id: 'r1' }]) : json('error'),
    );
    expect(await vietmapPlaces('x', withKeys(), clock)).toBe('busy');
  });

  it('a place with no name and no address is dropped, never named after the query (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).includes('/search/v4')
        ? json([{ ref_id: 'r1' }])
        : json({ lat: 11.94, lng: 108.44 }),
    );
    expect(await vietmapPlaces('Cà Phê Tùng Đà Lạt', withKeys(), clock)).toEqual([]);
  });

  it('the refund is written before the lookup returns: the next one sees it (review #92)', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    await db
      .prepare('INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?)')
      .bind('vietmap', vnDay(), VIETMAP_DAILY_CAP - 3)
      .run();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json([])); // no hit
    await vietmapPlaces('a', env, clock); // 497 → reserve 2 → refund 1 → 498
    expect(await vietmapPlaces('b', env, clock)).toEqual([]); // 498 + 2 fits: not busy
  });

  it('spent budget → not sent, late (not consulted: a better answer may come), no call', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await vietmapPlaces('x', withKeys(), { left: () => 0, signal: () => null })).toBe(
      'late',
    );
    expect(f).not.toHaveBeenCalled();
  });
});

describe(`VietMap daily cap of ${VIETMAP_DAILY_CAP} requests`, () => {
  const seed = async (db: D1Database, n: number) =>
    db
      .prepare('INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?)')
      .bind('vietmap', vnDay(), n)
      .run();
  const found = () =>
    vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) =>
        String(input).includes('/search/v4')
          ? json([{ ref_id: 'r1' }])
          : json({ name: 'X', lat: 11.94, lng: 108.44 }),
      );

  it('both requests are reserved first: a lookup never starts unless it can finish', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    await seed(db, VIETMAP_DAILY_CAP - 2);
    const f = found();
    expect(await vietmapPlaces('x', env, clock)).toHaveLength(1); // 498 + 2 = 500: fits
    expect(await usedBy(db, 'vietmap', vnDay())).toBe(VIETMAP_DAILY_CAP);
    f.mockClear();
    expect(await vietmapPlaces('x', env, clock)).toBe('busy');
    expect(f).not.toHaveBeenCalled();
  });

  it('one slot left is not enough for a lookup (search + place): not sent', async () => {
    const env = withKeys();
    await seed(env.DB as D1Database, VIETMAP_DAILY_CAP - 1);
    const f = found();
    expect(await vietmapPlaces('x', env, clock)).toBe('busy');
    expect(f).not.toHaveBeenCalled();
  });

  it('pastes at the same time never pass the cap together', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    await seed(db, VIETMAP_DAILY_CAP - 3);
    found();
    const answers = await Promise.all([
      vietmapPlaces('a', env, clock),
      vietmapPlaces('b', env, clock),
    ]);
    expect(answers.filter((a) => a === 'busy')).toHaveLength(1);
    expect(await usedBy(db, 'vietmap', vnDay())).toBeLessThanOrEqual(VIETMAP_DAILY_CAP);
  });

  it('only a request never sent is given back: errors and timeouts stay counted', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([])); // no hit: no place call
    await vietmapPlaces('x', env, clock);
    expect(await usedBy(db, 'vietmap', vnDay())).toBe(1);
    for (const reply of [
      () => new Response('no', { status: 429 }),
      () => new Response('down', { status: 503 }),
      () => new Response('<html>', { status: 200 }), // not JSON
    ]) {
      vi.restoreAllMocks();
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => reply());
      await vietmapPlaces('x', env, clock);
    }
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('t', 'TimeoutError'));
    await vietmapPlaces('x', env, clock);
    // 1 + four searches that left the Worker (their place calls never went: given back)
    expect(await usedBy(db, 'vietmap', vnDay())).toBe(5);
  });

  it('at the cap, an error never reopens a slot: nothing more is sent that day', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    await seed(db, VIETMAP_DAILY_CAP - 2);
    const f = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('down', { status: 503 }));
    expect(await vietmapPlaces('x', env, clock)).toBeNull();
    expect(f).toHaveBeenCalledTimes(1); // the search went out, the place call never did
    expect(await usedBy(db, 'vietmap', vnDay())).toBe(VIETMAP_DAILY_CAP - 1);
    f.mockClear();
    expect(await vietmapPlaces('x', env, clock)).toBe('busy'); // 1 slot left: not enough
    expect(f).not.toHaveBeenCalled();
  });
});

describe('VietMap: never counted for a request that never went out (review #92)', () => {
  it('signal already aborted (the page pin won): nothing sent, both uses given back', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const env = withKeys();
    const aborted = { left: () => 5000, signal: () => AbortSignal.abort() };
    expect(await vietmapPlaces('x', env, aborted)).toBe('late');
    expect(f).not.toHaveBeenCalled();
    expect(await usedBy(env.DB as D1Database, 'vietmap', vnDay())).toBe(0);
  });

  it(`fewer than ${VIETMAP_MIN_MS} ms left: no reservation, nothing sent`, async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const env = withKeys();
    expect(await vietmapPlaces('x', env, { left: () => VIETMAP_MIN_MS - 1, signal })).toBe('late');
    expect(f).not.toHaveBeenCalled();
    expect(await usedBy(env.DB as D1Database, 'vietmap', vnDay())).toBe(0);
  });

  it('the reservation itself used up the time: given back, nothing sent', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const env = withKeys();
    let calls = 0;
    const slow = { left: () => (calls++ === 0 ? 5000 : VIETMAP_MIN_MS - 1), signal };
    expect(await vietmapPlaces('x', env, slow)).toBe('late');
    expect(f).not.toHaveBeenCalled();
    expect(await usedBy(env.DB as D1Database, 'vietmap', vnDay())).toBe(0);
  });
});

describe('goongPlaces', () => {
  it('a point outside Vietnam (0,0, or out of range) is dropped (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      json({
        results: [
          { name: 'A', geometry: { location: { lat: 0, lng: 0 } } },
          { name: 'B', geometry: { location: { lat: 95, lng: 108.4 } } },
          { name: 'C', geometry: { location: { lat: 11.94, lng: 108.44 } } },
        ],
      }),
    );
    const got = await goongPlaces('x', withKeys(), clock);
    expect(got).toEqual([{ name: 'C', lat: 11.94, lng: 108.44, address: undefined }]);
  });

  it('no key → skipped, no network call', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await goongPlaces('x', { DB: fakeD1() }, clock)).toBe('skip');
    expect(f).not.toHaveBeenCalled();
  });

  it('answers with the Goong results as Places', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({
        results: [
          {
            name: 'Meek - homencoffee',
            formatted_address: '44 Khe Sanh',
            geometry: { location: { lat: 11.93833, lng: 108.45912 } },
          },
          { formatted_address: 'no geometry' },
        ],
      }),
    );
    expect(await goongPlaces('Meek Home', withKeys(), clock)).toEqual([
      { name: 'Meek - homencoffee', lat: 11.93833, lng: 108.45912, address: '44 Khe Sanh' },
    ]);
  });

  it(`daily cap of ${GOONG_DAILY_CAP}: the next lookup is skipped without a call`, async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ results: [] }));
    const env = withKeys();
    for (let i = 0; i < GOONG_DAILY_CAP; i++) await goongPlaces('x', env, clock);
    expect(f).toHaveBeenCalledTimes(GOONG_DAILY_CAP);
    expect(await goongPlaces('x', env, clock)).toBe('busy');
    expect(f).toHaveBeenCalledTimes(GOONG_DAILY_CAP);
  });

  it(`monthly cap of ${GOONG_MONTHLY_CAP} is enforced even on a fresh day`, async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ results: [] }));
    const env = withKeys();
    const month = vnDay().slice(0, 7);
    await (env.DB as D1Database)
      .prepare('INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?)')
      .bind('goong', month, GOONG_MONTHLY_CAP)
      .run();
    expect(await goongPlaces('x', env, clock)).toBe('busy');
    expect(f).not.toHaveBeenCalled();
  });

  it('a database failure: Goong not sent, busy, never throws (review #92)', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await goongPlaces('x', { ...withKeys(), DB: brokenDb() }, clock)).toBe('busy');
    expect(f).not.toHaveBeenCalled();
  });

  it('a request sent stays counted in both caps, even when Goong answers 4xx/5xx', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    for (const status of [503, 429]) {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status }));
      await goongPlaces('x', env, clock);
      vi.restoreAllMocks();
    }
    expect(await used(db, vnDay())).toBe(2);
    expect(await used(db, vnDay().slice(0, 7))).toBe(2);
  });

  it('at the daily cap, an error never reopens a slot', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    await db
      .prepare('INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?)')
      .bind('goong', vnDay(), GOONG_DAILY_CAP - 1)
      .run();
    const f = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('down', { status: 503 }));
    expect(await goongPlaces('x', env, clock)).toBeNull(); // the last slot: sent, failed
    f.mockClear();
    expect(await goongPlaces('x', env, clock)).toBe('busy');
    expect(f).not.toHaveBeenCalled();
  });

  it('the day is counted in Vietnam time: 18:00 UTC is already the next day (review #92)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T18:00:00Z')); // 01:00 on the 11th in Vietnam
    try {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ results: [] }));
      const env = withKeys();
      await goongPlaces('x', env, clock);
      expect(await used(env.DB as D1Database, '2026-12-11')).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a timeout after sending is kept counted: it may still be billed (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
    const env = withKeys();
    expect(await goongPlaces('x', env, clock)).toBeNull();
    expect(await used(env.DB as D1Database, vnDay())).toBe(1);
  });

  it('no time left: nothing sent, the quota is given back (review #92)', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const env = withKeys();
    expect(await goongPlaces('x', env, { left: () => 5000, signal: () => null })).toBe('late');
    expect(f).not.toHaveBeenCalled();
    expect(await used(env.DB as D1Database, vnDay())).toBe(0);
  });

  it('a malformed 200 (results not a list, null items, string coordinates) never throws (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ results: { a: 1 } }));
    expect(await goongPlaces('x', withKeys(), clock)).toBe('busy'); // malformed: not a real miss
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      json({
        results: [
          null,
          { geometry: null },
          { name: 'A', geometry: { location: { lat: '10.7', lng: '106.6' } } },
          { name: 'B', geometry: { location: { lat: 'x', lng: 1 } } },
        ],
      }),
    );
    expect(await goongPlaces('x', withKeys(), clock)).toEqual([
      { name: 'A', lat: 10.7, lng: 106.6, address: undefined },
    ]);
  });

  it(`fewer than ${GOONG_MIN_MS} ms left: not sent, no quota taken (review #92)`, async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const env = withKeys();
    expect(await goongPlaces('x', env, { left: () => GOONG_MIN_MS - 1, signal })).toBe('late');
    expect(f).not.toHaveBeenCalled();
    expect(await used(env.DB as D1Database, vnDay())).toBe(0);
  });

  it('a result with no name and no address is dropped (review #92)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      json({ results: [{ geometry: { location: { lat: 11.94, lng: 108.44 } } }] }),
    );
    expect(await goongPlaces('Cà Phê Tùng', withKeys(), clock)).toEqual([]);
  });

  it('the month cap is checked first: a full month never holds a day use (review #92)', async () => {
    const env = withKeys();
    const db = env.DB as D1Database;
    await db
      .prepare('INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?)')
      .bind('goong', vnDay().slice(0, 7), GOONG_MONTHLY_CAP)
      .run();
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await goongPlaces('x', env, clock)).toBe('busy');
    expect(f).not.toHaveBeenCalled();
    expect(await used(db, vnDay())).toBe(0);
  });
});

describe('quota table failing (review #92)', () => {
  it('is logged once per isolate, never per paste', async () => {
    vi.resetModules();
    const fresh = await import('./providers');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = { ...withKeys(), DB: brokenDb() };
    expect(await fresh.vietmapPlaces('x', env, clock)).toBe('busy');
    expect(await fresh.goongPlaces('x', env, clock)).toBe('busy');
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]![0])).toMatch(/geo_quota/);
  });
});

describe('a slow database never holds a paste past its time (review #92)', () => {
  /** A D1 whose writes never come back (a far primary, a stall). */
  const stalledDb = () =>
    ({
      prepare: () => ({ bind: () => ({ run: () => new Promise(() => {}) }) }),
      batch: () => new Promise(() => {}),
    }) as unknown as D1Database;
  const shortClock = (ms: number): Clock => {
    const end = Date.now() + ms;
    return { left: () => end - Date.now(), signal };
  };

  it('VietMap: the reservation is given up once its time is spent: late, nothing sent', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const start = Date.now();
    const env = { ...withKeys(), DB: stalledDb() };
    expect(await vietmapPlaces('x', env, shortClock(VIETMAP_MIN_MS + 100))).toBe('late');
    expect(Date.now() - start).toBeLessThan(3000); // a stalled write would never return
    expect(f).not.toHaveBeenCalled();
  });

  it('Goong: the same', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const start = Date.now();
    const env = { ...withKeys(), DB: stalledDb() };
    expect(await goongPlaces('x', env, shortClock(GOONG_MIN_MS + 100))).toBe('late');
    expect(Date.now() - start).toBeLessThan(3000); // a stalled write would never return
    expect(f).not.toHaveBeenCalled();
  });
});

describe('a reservation that lands after it was given up (review #92)', () => {
  it('is given back: a slow D1 never quietly lowers the cap', async () => {
    const real = fakeD1();
    const slow = (st: D1PreparedStatement) =>
      new Promise((r) => setTimeout(() => r(st.run()), 900));
    const DB = {
      // Only the reservation (INSERT) is slow; the refund goes through at once.
      prepare: (sql: string) =>
        sql.startsWith('INSERT')
          ? { bind: (...a: unknown[]) => ({ run: () => slow(real.prepare(sql).bind(...a)) }) }
          : real.prepare(sql),
      batch: (stmts: D1PreparedStatement[]) => real.batch(stmts),
    } as unknown as D1Database;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = vi.spyOn(globalThis, 'fetch');
    const end = Date.now() + VIETMAP_MIN_MS + 50;
    const tight: Clock = { left: () => end - Date.now(), signal };
    expect(await vietmapPlaces('x', { ...withKeys(), DB }, tight)).toBe('late');
    expect(f).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 1000)); // the write lands, then the refund
    expect(await usedBy(real, 'vietmap', vnDay())).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('Goong with its signal aborted already (review #92)', () => {
  it('nothing is sent, and the reserved use is given back', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ results: [] }));
    const env = withKeys();
    const db = env.DB as D1Database;
    const gone = { left: () => 5000, signal: () => AbortSignal.abort() };
    expect(await goongPlaces('x', env, gone)).toBe('late');
    expect(f).not.toHaveBeenCalled();
    expect(await used(db, vnDay())).toBe(0);
    expect(await used(db, vnDay().slice(0, 7))).toBe(0);
  });
});

describe('review #92, round 10', () => {
  it('a late reservation refund is handed to waitUntil, so it outlives the response', async () => {
    const real = fakeD1();
    const DB = {
      prepare: (sql: string) =>
        sql.startsWith('INSERT')
          ? {
              bind: (...a: unknown[]) => ({
                run: () =>
                  new Promise((r) =>
                    setTimeout(
                      () =>
                        r(
                          real
                            .prepare(sql)
                            .bind(...a)
                            .run(),
                        ),
                      900,
                    ),
                  ),
              }),
            }
          : real.prepare(sql),
      batch: (stmts: D1PreparedStatement[]) => real.batch(stmts),
    } as unknown as D1Database;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const kept: Promise<unknown>[] = [];
    const end = Date.now() + VIETMAP_MIN_MS + 50;
    const tight: Clock = { left: () => end - Date.now(), signal };
    const env = { ...withKeys(), DB, defer: (p: Promise<unknown>) => void kept.push(p) };
    expect(await vietmapPlaces('x', env, tight)).toBe('late');
    expect(kept).toHaveLength(1);
    await kept[0];
    expect(await usedBy(real, 'vietmap', vnDay())).toBe(0);
  });

  it('a refused key (401/403) is logged once per isolate, not silently', async () => {
    vi.resetModules();
    const fresh = await import('./providers');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response('no', { status: 401 }),
    );
    expect(await fresh.vietmapPlaces('x', withKeys(), clock)).toBe('busy');
    expect(await fresh.vietmapPlaces('y', withKeys(), clock)).toBe('busy');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toMatch(/vietmap refused the key/);
  });
});

describe('review #92, round 11', () => {
  it('every refund is handed to waitUntil too, not only a late reservation', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json([])); // no hit: 1 back
    const kept: Promise<unknown>[] = [];
    const env = { ...withKeys(), defer: (p: Promise<unknown>) => void kept.push(p) };
    expect(await vietmapPlaces('x', env, clock)).toEqual([]);
    expect(kept).toHaveLength(1);
  });
});
