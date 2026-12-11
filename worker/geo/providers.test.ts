import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeD1 } from '../testutil';
import { GOONG_DAILY_CAP, GOONG_MONTHLY_CAP, goongPlaces, vietmapPlaces } from './providers';

const signal = () => AbortSignal.timeout(5000);
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const withKeys = (): Parameters<typeof goongPlaces>[1] => ({
  DB: fakeD1(),
  VIETMAP_API_KEY: 'vm-key',
  GOONG_API_KEY: 'gg-key',
});

afterEach(() => vi.restoreAllMocks());

describe('vietmapPlaces', () => {
  it('no key → skipped, no network call', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await vietmapPlaces('x', { DB: fakeD1() }, signal())).toBe('skip');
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
    expect(await vietmapPlaces('44 Khe Sanh, Đà Lạt', withKeys(), signal())).toEqual([
      { name: '44 Khe Sanh', lat: 11.9, lng: 108.4, address: '44 Khe Sanh, Xuân Hương-Đà Lạt' },
    ]);
  });

  it('no hits → answered with nothing (not an outage)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([]));
    expect(await vietmapPlaces('nothing', withKeys(), signal())).toEqual([]);
  });

  it('HTTP error → not answered (null), so the next source is tried', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 503 }));
    expect(await vietmapPlaces('x', withKeys(), signal())).toBeNull();
  });

  it('spent budget (no signal) → not answered, no call', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await vietmapPlaces('x', withKeys(), null)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});

describe('goongPlaces', () => {
  it('no key → skipped, no network call', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await goongPlaces('x', { DB: fakeD1() }, signal())).toBe('skip');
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
    expect(await goongPlaces('Meek Home', withKeys(), signal())).toEqual([
      { name: 'Meek - homencoffee', lat: 11.93833, lng: 108.45912, address: '44 Khe Sanh' },
    ]);
  });

  it(`daily cap of ${GOONG_DAILY_CAP}: the next lookup is skipped without a call`, async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ results: [] }));
    const env = withKeys();
    for (let i = 0; i < GOONG_DAILY_CAP; i++) await goongPlaces('x', env, signal());
    expect(f).toHaveBeenCalledTimes(GOONG_DAILY_CAP);
    expect(await goongPlaces('x', env, signal())).toBe('skip');
    expect(f).toHaveBeenCalledTimes(GOONG_DAILY_CAP);
  });

  it(`monthly cap of ${GOONG_MONTHLY_CAP} is enforced even on a fresh day`, async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ results: [] }));
    const env = withKeys();
    const month = new Date().toISOString().slice(0, 7);
    await (env.DB as D1Database)
      .prepare('INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?)')
      .bind('goong', month, GOONG_MONTHLY_CAP)
      .run();
    expect(await goongPlaces('x', env, signal())).toBe('skip');
    expect(f).not.toHaveBeenCalled();
  });
});
