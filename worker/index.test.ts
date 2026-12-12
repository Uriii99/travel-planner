import { afterEach, describe, expect, it, vi } from 'vitest';
import app from './index';
import { fakeD1 } from './testutil';
import { MIN_CLIENT_DATA_VERSION } from '../src/types/dataVersion';

function mockEnv(first: () => Promise<unknown>): Env {
  const DB = { prepare: () => ({ first, bind: () => ({ first }) }) } as unknown as D1Database;
  return { DB, SESSION_SECRET: 'test-session-secret-32-bytes-long!' } as unknown as Env;
}

const authCookie = async () => {
  const { createSessionToken } = await import('./auth/session');
  return `__Host-session=${await createSessionToken('test-session-secret-32-bytes-long!', { sid: 's-test', userId: 'u-test', username: 'tester', tv: 0 })}`;
};

// The auth middleware reads the session row joined with the user (issue #44).
const okEnv = () =>
  mockEnv(
    async () => ({ token_version: 0, expires_at: Date.now() + 86_400_000 }) as never as unknown,
  );

afterEach(() => vi.restoreAllMocks());

describe('GET /api/health', () => {
  it('returns ok when the database responds', async () => {
    const res = await app.request('/api/health', {}, okEnv());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: true });
    expect(Object.keys(body).sort()).toEqual(['ok', 'time']);
  });

  it('returns a generic 500 when the database fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = mockEnv(async () => {
      throw new Error('D1_ERROR: no such table: trips');
    });
    const res = await app.request('/api/health', {}, env);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ok: false, error: 'Database unavailable' });
    expect(text).not.toContain('D1_ERROR');
    expect(log).toHaveBeenCalled();
  });
});

describe('GET /api/geo/resolve', () => {
  const resolve = async (url: string) =>
    app.request(
      `/api/geo/resolve?url=${encodeURIComponent(url)}`,
      { headers: { cookie: await authCookie() } },
      okEnv(),
    );
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

  it('follows a short link to a Google Maps URL', async () => {
    const target = 'https://www.google.com/maps/place/X/@11.9,108.4,15z';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(redirect(target));
    const res = await resolve('https://maps.app.goo.gl/abc');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: target });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://maps.app.goo.gl/abc',
      expect.objectContaining({ redirect: 'manual', signal: expect.any(AbortSignal) }),
    );
  });

  it.each([
    'https://evil.example/x',
    'http://maps.app.goo.gl/abc',
    'https://maps.app.goo.gl.evil.example/x',
    '',
  ])('rejects %s without fetching', async (url) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    expect((await resolve(url)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not follow redirects to other hosts', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(redirect('https://evil.example/maps'));
    expect((await resolve('https://maps.app.goo.gl/abc')).status).toBe(422);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after a few hops and on non-redirects', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(redirect('https://maps.app.goo.gl/loop'));
    expect((await resolve('https://maps.app.goo.gl/abc')).status).toBe(422);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockResolvedValue(new Response('nope', { status: 404 }));
    expect((await resolve('https://maps.app.goo.gl/abc')).status).toBe(422);
  });
});

describe('GET /api/geo/resolve — link that only names the place (issue #2)', () => {
  // The issue's real link resolves to this: a name + text address, no coordinates.
  const SHORT = 'https://maps.app.goo.gl/KJrQpAmNJKuUjdC29';
  const RESOLVED =
    'https://maps.google.com/?q=Win+Villa+Coffee,+5+Khe+Sanh,+Xu%C3%A2n+H%C6%B0%C6%A1ng+-+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng&ftid=0x3171136107aad9ad:0x8ee88fa558b8064d';
  const feature = (props: Record<string, string>, lat: number, lng: number) => ({
    geometry: { coordinates: [lng, lat] },
    properties: { countrycode: 'VN', ...props },
  });
  // What Photon really returns for "Win Villa Coffee" (checked 03/12/2026): the building on
  // Khe Sanh, Đà Lạt — without its name.
  const UNNAMED_ON_KHE_SANH = feature(
    { street: 'Khe Sanh', city: 'Đà Lạt', state: 'Lâm Đồng', osm_value: 'guest_house' },
    11.93801,
    108.45976,
  );
  const ROY_VILLA = feature(
    { name: 'ROY Villa - Coffee', street: 'Trần Bình Trọng', city: 'Đà Lạt', state: 'Lâm Đồng' },
    11.94568,
    108.42901,
  );

  /** fetch double: the short link redirects, Photon answers `photon(query)`, the place page is `page`. */
  function network(photon: (q: string) => unknown[], page = '<html>no pin here</html>') {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith('https://maps.app.goo.gl/'))
        return new Response(null, { status: 302, headers: { location: RESOLVED } });
      if (url.startsWith('https://www.google.com/maps/place/'))
        return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (url.startsWith('https://photon.komoot.io/api/')) {
        const q = new URL(url).searchParams.get('q') ?? '';
        return Response.json({ features: photon(q) });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
  }
  const photonQueries = (m: ReturnType<typeof network>) =>
    m.mock.calls
      .map(([i]) => String(i))
      .filter((u) => u.startsWith('https://photon'))
      .map((u) => new URL(u).searchParams.get('q'));
  const resolve = async (url: string) =>
    app.request(
      `/api/geo/resolve?url=${encodeURIComponent(url)}`,
      { headers: { cookie: await authCookie() } },
      okEnv(),
    );

  it('locates it by name in ONE call: place with the link name + address, Photon point', async () => {
    const m = network(() => [UNNAMED_ON_KHE_SANH]);
    const res = await resolve(SHORT);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      url: RESOLVED,
      query: 'Win Villa Coffee',
      place: {
        name: 'Win Villa Coffee',
        lat: 11.93801,
        lng: 108.45976,
        address: '5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng',
      },
    });
    // the address first (issue #59; the bare street there is not sure), then stops at the sure hit
    expect(photonQueries(m)).toEqual(['5 Khe Sanh, Đà Lạt', 'Win Villa Coffee Đà Lạt']);
  });

  it('unsure → only RELEVANT candidates: another café in town is not offered (issue #59)', async () => {
    const sameName = feature({ name: 'Win Villa Coffee', city: 'Hà Nội' }, 21.03, 105.85);
    network((q) => (q.startsWith('Win Villa Coffee') ? [ROY_VILLA, sameName] : []));
    const body = (await (await resolve(SHORT)).json()) as Record<string, unknown>;
    expect(body.place).toBeUndefined();
    expect(body.query).toBe('Win Villa Coffee');
    expect(body.address).toBe('5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng');
    // ROY Villa (other name, other street) dropped; the same name elsewhere is the user's call
    expect(body.candidates).toEqual([
      expect.objectContaining({ name: 'Win Villa Coffee', lat: 21.03, lng: 105.85 }),
    ]);
  });

  it('issue #59: "Meek Home, 44 Khe Sanh…" — no homestays by another name, the street is offered', async () => {
    const MEEK =
      'https://maps.google.com?q=Meek+Home,+44+Khe+Sanh,+Xu%C3%A2n+H%C6%B0%C6%A1ng+-+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng&ftid=0x317113b3a3b5c9f7:0x1';
    // Real Photon answers (07/12/2026): the street for the address, other homestays by name.
    const street = feature(
      { name: 'Khe Sanh', district: 'Xuân Hương', city: 'Đà Lạt' },
      11.93654,
      108.45856,
    );
    const other = feature({ name: 'Dalat Lacasa Homestay', city: 'Đà Lạt' }, 11.95, 108.44);
    const elsewhere = feature(
      { name: 'Hồ Khe Sanh', district: 'Trúc Lâm', state: 'Thanh Hóa' },
      19.39,
      105.73,
    );
    const m = network((q) =>
      q.includes('Khe Sanh') ? [street, elsewhere] : q.startsWith('Meek Home') ? [other] : [],
    );
    const body = (await (await resolve(MEEK)).json()) as Record<string, unknown>;
    expect(photonQueries(m)[0]).toBe('44 Khe Sanh, Đà Lạt'); // the address first
    expect(body.place).toBeUndefined(); // the street is not the house: never "sure"
    expect(body.query).toBe('Meek Home');
    expect(body.address).toBe('44 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng');
    expect(body.candidates).toEqual([expect.objectContaining({ name: 'Khe Sanh', lat: 11.93654 })]);
  });

  it('issue #59: Photon knows the house number → filled in from the address alone', async () => {
    const house = feature(
      { housenumber: '5', street: 'Khe Sanh', district: 'Xuân Hương', city: 'Đà Lạt' },
      11.938,
      108.4597,
    );
    const m = network((q) => (q === '5 Khe Sanh, Đà Lạt' ? [house] : []));
    const body = (await (await resolve(SHORT)).json()) as Record<string, unknown>;
    expect(body.place).toEqual({
      name: 'Win Villa Coffee',
      lat: 11.938,
      lng: 108.4597,
      address: '5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng',
    });
    expect(photonQueries(m)).toEqual(['5 Khe Sanh, Đà Lạt']);
  });

  it('Photon finds nothing → 200 with empty candidates (no dead error), all 3 queries tried', async () => {
    const m = network(() => []);
    const res = await resolve(SHORT);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      url: RESOLVED,
      query: 'Win Villa Coffee',
      address: '5 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng',
      candidates: [],
    });
    expect(photonQueries(m)).toEqual([
      '5 Khe Sanh, Đà Lạt',
      'Win Villa Coffee Đà Lạt',
      'Win Villa Coffee',
    ]);
  });

  it('a street-only hit is a suggestion, never "sure" (it is just the street)', async () => {
    const street = feature(
      { name: 'Khe Sanh', city: 'Đà Lạt', osm_value: 'trunk' },
      11.9365,
      108.4586,
    );
    // what Photon really answers for the address when OSM lacks the number
    network((q) => (q === '5 Khe Sanh, Đà Lạt' ? [street] : []));
    const body = (await (await resolve(SHORT)).json()) as Record<string, unknown>;
    expect(body.place).toBeUndefined();
    expect(body.candidates).toHaveLength(1);
  });

  it('many name hits never push the address query’s street out of the 5 suggestions (PR #60 review)', async () => {
    const street = feature(
      { name: 'Khe Sanh', city: 'Đà Lạt', osm_value: 'trunk' },
      11.9365,
      108.4586,
    );
    const cities = ['Hà Nội', 'Huế', 'Vũng Tàu', 'Cần Thơ', 'Hải Phòng', 'Nha Trang'];
    const branches = cities.map((city, i) =>
      feature({ name: 'Win Villa Coffee', city }, 10 + i, 106 + i),
    );
    network((q) => (q === '5 Khe Sanh, Đà Lạt' ? [street] : branches));
    const body = (await (await resolve(SHORT)).json()) as {
      place?: unknown;
      candidates: { lat: number }[];
    };
    expect(body.place).toBeUndefined();
    expect(body.candidates).toHaveLength(5);
    expect(body.candidates.map((c) => c.lat)).toContain(11.9365);
    expect(body.candidates[0]!.lat).toBe(10); // name matches still come first
  });

  it('a chain store: same name in other cities is only a suggestion, never filled in (review PR #31)', async () => {
    // Photon's real top hits for "Highlands Coffee Đà Lạt" / "Highlands Coffee" (03/12/2026).
    const HIGHLANDS_LINK =
      'https://maps.google.com/?q=Highlands+Coffee,+12+Ba+Th%C3%A1ng+Hai,+Ph%C6%B0%E1%BB%9Dng+1+-+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng';
    const hn = feature({ name: 'Highlands Coffee', city: 'Hà Nội' }, 21.03, 105.85);
    const bn = feature(
      { name: 'Highlands Coffee', city: 'Bắc Ninh', state: 'Bac Ninh' },
      21.18,
      106.07,
    );
    network(() => [hn, bn]);
    const body = (await (await resolve(HIGHLANDS_LINK)).json()) as Record<string, unknown>;
    expect(body.place).toBeUndefined();
    expect(body.query).toBe('Highlands Coffee');
    expect((body.candidates as unknown[]).length).toBe(2); // offered, the user decides
  });

  it('every outgoing call has a time limit; a redirect that times out is a 422, not a 500', async () => {
    const m = network(() => []);
    await resolve(SHORT);
    for (const [, init] of m.mock.calls)
      expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
    m.mockImplementation(async () => {
      throw new DOMException('The operation timed out', 'TimeoutError');
    });
    expect((await resolve('https://maps.app.goo.gl/other')).status).toBe(422);
  });

  it('a long Google Maps link with ?q= is accepted directly — no redirect fetch', async () => {
    const m = network(() => [UNNAMED_ON_KHE_SANH]);
    const body = (await (await resolve(RESOLVED)).json()) as Record<string, unknown>;
    expect(body.place).toMatchObject({ name: 'Win Villa Coffee', lat: 11.93801 });
    expect(m.mock.calls.some(([i]) => String(i).includes('goo.gl'))).toBe(false);
  });

  it('a link WITH coordinates: no geocoding at all', async () => {
    const m = network(() => [UNNAMED_ON_KHE_SANH]);
    const withPin = 'https://www.google.com/maps/place/X/@11.9,108.4,15z';
    expect(await (await resolve(withPin)).json()).toEqual({ url: withPin });
    expect(m).not.toHaveBeenCalled();
  });

  it('Photon down (network error) → empty candidates, not a 500', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).startsWith('https://maps.app.goo.gl/'))
        return new Response(null, { status: 302, headers: { location: RESOLVED } });
      throw new TypeError('fetch failed');
    });
    const res = await resolve(SHORT);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { candidates: unknown[]; partial?: boolean };
    expect(body.candidates).toEqual([]);
    // told apart from a real "nothing relevant" (PR #60 review)
    expect(body.partial).toBe(true);
  });

  it('answers are cached per link (short links never change): second call fetches nothing', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    try {
      const m = network(() => [UNNAMED_ON_KHE_SANH]);
      const first = await (await resolve(SHORT)).json();
      const calls = m.mock.calls.length;
      expect(await (await resolve(SHORT)).json()).toEqual(first);
      expect(m.mock.calls.length).toBe(calls);
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=2592000');
      // A Photon outage (a query never answered) is NOT cached: retried next time.
      const photon = (outage: boolean) =>
        m.mockImplementation(async (input) =>
          String(input).startsWith('https://maps.app.goo.gl/')
            ? new Response(null, { status: 302, headers: { location: RESOLVED } })
            : outage
              ? new Response('busy', { status: 503 })
              : Response.json({ features: [] }),
        );
      store.clear();
      photon(true);
      await resolve(SHORT);
      expect(store.size).toBe(0);
      // A real "nothing relevant" (every query answered) IS cached, one day only (PR #60
      // review: else each paste fires every Photon query again).
      photon(false);
      await resolve(SHORT);
      expect(store.size).toBe(1);
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=86400');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  describe('GET /api/geo/resolve — place page pin (issue #2, Google link)', () => {
    const PLACE_URL = 'https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2!3m1!1s0x0:0x1';
    it('a link that names the place takes the exact pin of its page, not a text guess', async () => {
      // The pin follows the place's own id: surely this place.
      const page = '<html><script>x=[[1,"!1s0x0:0x1!3d11.93801!4d108.45976"]]</script></html>';
      const photon = vi.fn(() => [] as unknown[]);
      network(photon, page);
      const res = await app.request(
        `/api/geo/resolve?url=${encodeURIComponent(PLACE_URL)}`,
        { headers: { cookie: await authCookie() } },
        okEnv(),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { place?: unknown };
      expect(body.place).toEqual({
        name: 'Win Villa Coffee',
        lat: 11.93801,
        lng: 108.45976,
        mapsUrl: PLACE_URL,
      });
      // The page's pin, not a text guess: no suggestions mixed in. (Photon may be sent: the
      // link's name is searchable now — PR #96 review.)
      expect((body as { candidates?: unknown }).candidates).toBeUndefined();
    });

    it('a lone pin without the place id is the first suggestion, not the place (PR #96 review)', async () => {
      const page = '<html><script>x=[[1,"!3d11.93801!4d108.45976"]]</script></html>';
      const photon = vi.fn(() => [] as unknown[]);
      network(photon, page);
      const res = await app.request(
        `/api/geo/resolve?url=${encodeURIComponent(PLACE_URL)}`,
        { headers: { cookie: await authCookie() } },
        okEnv(),
      );
      const body = (await res.json()) as {
        place?: unknown;
        candidates?: unknown[];
        query?: string;
      };
      expect(body.place).toBeUndefined();
      expect(body.query).toBe('Win Villa Coffee'); // the app's "chọn đúng địa điểm" list
      expect(body.candidates?.[0]).toEqual({
        name: 'Win Villa Coffee',
        lat: 11.93801,
        lng: 108.45976,
        mapsUrl: PLACE_URL,
      });
    });

    it('a redirect off Google Maps is refused: that host is never fetched (SSRF guard)', async () => {
      const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url === PLACE_URL)
          return new Response(null, {
            status: 302,
            headers: { location: 'https://evil.example/pin' },
          });
        if (url.startsWith('https://photon.komoot.io/api/')) return Response.json({ features: [] });
        throw new Error(`unexpected fetch ${url}`);
      });
      const res = await app.request(
        `/api/geo/resolve?url=${encodeURIComponent(PLACE_URL)}`,
        { headers: { cookie: await authCookie() } },
        okEnv(),
      );
      expect(spy.mock.calls.some(([u]) => String(u).includes('evil.example'))).toBe(false);
      expect(res.status).toBe(200);
      expect(((await res.json()) as { place?: unknown }).place).toBeUndefined();
    });

    it('a place named "name, address" keeps them apart (review phase-9)', async () => {
      const url =
        'https://www.google.com/maps/place/Ph%E1%BB%9F+Th%C3%ACn,+13+L%C3%B2+%C4%90%C3%BAc,+H%C3%A0+N%E1%BB%99i/data=!4m2';
      network(() => [], '<html>"!3d21.0153!4d105.8566"</html>');
      const body = (await resolve(url).then((r) => r.json())) as {
        candidates?: Record<string, unknown>[];
      };
      // A lone pin (no place id) is offered as the first suggestion (PR #96 review).
      expect(body.candidates?.[0]).toMatchObject({
        name: 'Phở Thìn',
        address: '13 Lò Đúc, Hà Nội',
      });
    });

    it('a body that errors mid-read is a miss, not a 500: the request still answers (review phase-9)', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url === PLACE_URL) {
          const body = new ReadableStream({
            pull(ctl) {
              ctl.error(new DOMException('timed out', 'AbortError'));
            },
          });
          return new Response(body, { headers: { 'content-type': 'text/html' } });
        }
        if (url.startsWith('https://photon.komoot.io/api/')) return Response.json({ features: [] });
        throw new Error(`unexpected fetch ${url}`);
      });
      const res = await resolve(PLACE_URL);
      // Before: the read's AbortError escaped placeFromPage → onError → 500.
      expect(res.status).toBe(200);
      expect(((await res.json()) as { place?: unknown }).place).toBeUndefined();
    });

    it('a redirect whose body cancel rejects, or a malformed Location, is a miss, not a 500 (review phase-9)', async () => {
      for (const res302 of [
        () =>
          new Response(
            new ReadableStream({
              start: (ctl) => ctl.error(new DOMException('timed out', 'AbortError')),
            }),
            { status: 302, headers: { location: '/maps/place/Win+Villa+Coffee/x' } },
          ),
        () => new Response(null, { status: 302, headers: { location: 'https://[bad' } }),
      ]) {
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
          const url = String(input instanceof Request ? input.url : input);
          if (url === PLACE_URL) return res302();
          if (url.startsWith('https://photon.komoot.io/api/'))
            return Response.json({ features: [] });
          throw new Error(`unexpected fetch ${url}`);
        });
        const res = await resolve(PLACE_URL);
        expect(res.status).toBe(200);
        vi.restoreAllMocks();
      }
    });

    it('a text answer found while the page went unanswered is cached a day, not 30 (review phase-9)', async () => {
      const store = new Map<string, Response>();
      vi.stubGlobal('caches', {
        default: {
          match: async (req: Request) => store.get(req.url)?.clone(),
          put: async (req: Request, res: Response) => void store.set(req.url, res),
        },
      });
      const WIN = feature({ name: 'Win Villa Coffee', city: 'Đà Lạt' }, 11.938, 108.459);
      const ttlWith = async (page: () => Response) => {
        store.clear();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
          const url = String(input instanceof Request ? input.url : input);
          if (url === PLACE_URL) return page();
          if (url.startsWith('https://photon.komoot.io/api/'))
            return Response.json({ features: [WIN] });
          throw new Error(`unexpected fetch ${url}`);
        });
        expect((await resolve(PLACE_URL)).status).toBe(200);
        return [...store.values()][0]?.headers.get('cache-control');
      };
      try {
        // Google refused the Worker: the exact pin gets another try tomorrow.
        expect(await ttlWith(() => new Response('busy', { status: 429 }))).toBe(
          'public, max-age=86400',
        );
        // The page was read and has no pin: the text answer is the answer, kept 30 days.
        expect(
          await ttlWith(
            () => new Response('<html>no pin</html>', { headers: { 'content-type': 'text/html' } }),
          ),
        ).toBe('public, max-age=2592000');
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('the page and the text search run side by side: a slow page costs Photon nothing (review phase-9)', async () => {
      const BOTH =
        'https://www.google.com/maps/place/Win+Villa+Coffee/?q=Win+Villa+Coffee,+5+Khe+Sanh,+%C4%90%C3%A0+L%E1%BA%A1t';
      let photonCalls = 0;
      let photonBeforePage = false;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url.startsWith('https://photon.komoot.io/api/')) {
          photonCalls++;
          return Response.json({ features: [] });
        }
        if (url.startsWith('https://www.google.com/maps/place/')) {
          // The page answers only after the text search has already asked Photon.
          await new Promise((r) => setTimeout(r, 20));
          photonBeforePage = photonCalls > 0;
          return new Response('<html>no pin</html>', { headers: { 'content-type': 'text/html' } });
        }
        throw new Error(`unexpected fetch ${url}`);
      });
      const res = await resolve(BOTH);
      expect(res.status).toBe(200);
      expect(photonBeforePage).toBe(true);
    });

    it('a redirect to a look-alike host (google.com.xyz) is never fetched (review phase-9)', async () => {
      const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url === PLACE_URL)
          return new Response(null, {
            status: 302,
            headers: { location: 'https://google.com.xyz/maps/place/X' },
          });
        if (url.startsWith('https://photon.komoot.io/api/')) return Response.json({ features: [] });
        throw new Error(`unexpected fetch ${url}`);
      });
      await resolve(PLACE_URL);
      expect(spy.mock.calls.some(([u]) => String(u).includes('google.com.xyz'))).toBe(false);
    });

    it('a page without a pin falls back to the text search as before', async () => {
      network(() => [], '<html>no pin</html>');
      const res = await app.request(
        `/api/geo/resolve?url=${encodeURIComponent(PLACE_URL)}`,
        { headers: { cookie: await authCookie() } },
        okEnv(),
      );
      const body = (await res.json()) as { place?: unknown };
      expect(body.place).toBeUndefined();
    });
  });
});

describe('GET /api/geo/resolve — partial answers are not cached (PR #60 review)', () => {
  it('suggestions found but one query unanswered (slow/down Photon) → kept 10 minutes only', async () => {
    const RESOLVED =
      'https://maps.google.com/?q=Win+Villa+Coffee,+5+Khe+Sanh,+Xu%C3%A2n+H%C6%B0%C6%A1ng+-+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng';
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    try {
      const street = {
        geometry: { coordinates: [108.4586, 11.9365] },
        properties: { countrycode: 'VN', name: 'Khe Sanh', city: 'Đà Lạt' },
      };
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const q = new URL(String(input)).searchParams.get('q') ?? '';
        // the street answers; the name queries time out
        return q.includes('Khe Sanh')
          ? Response.json({ features: [street] })
          : new Response('', { status: 504 });
      });
      const res = await app.request(
        `/api/geo/resolve?url=${encodeURIComponent(RESOLVED)}`,
        { headers: { cookie: await authCookie() } },
        okEnv(),
      );
      expect(((await res.json()) as { candidates: unknown[] }).candidates).toHaveLength(1);
      // kept 10 minutes only: repeated pastes during the outage stay fast, and soon after
      // it the skipped query (maybe the exact place) runs again (PR #60 review)
      expect(store.size).toBe(1);
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=600');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('GET /api/geo/resolve — a Photon 4xx is an answer, not an outage (PR #60 review)', () => {
  it('400 for one query → still cached (else every paste repeats all queries); 429/403 → not', async () => {
    const RESOLVED =
      'https://maps.google.com/?q=Win+Villa+Coffee,+5+Khe+Sanh,+Xu%C3%A2n+H%C6%B0%C6%A1ng+-+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng';
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    const ask = async () =>
      app.request(
        `/api/geo/resolve?url=${encodeURIComponent(RESOLVED)}`,
        { headers: { cookie: await authCookie() } },
        okEnv(),
      );
    try {
      const reply = (status: number) =>
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
          const q = new URL(String(input)).searchParams.get('q') ?? '';
          return q.startsWith('5 Khe Sanh')
            ? new Response('bad query', { status })
            : Response.json({ features: [] });
        });
      reply(429);
      await ask();
      expect(store.size).toBe(0); // rate-limited: not answered, retried next time
      vi.restoreAllMocks();
      reply(403);
      await ask();
      expect(store.size).toBe(0); // the Worker blocked: never a cached "nothing here"
      vi.restoreAllMocks();
      reply(400);
      expect(((await (await ask()).json()) as { candidates: unknown[] }).candidates).toEqual([]);
      expect(store.size).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('API hardening', () => {
  it('returns JSON 404 for unknown API routes when authenticated, 401 when not', async () => {
    const anon = await app.request('/api/does-not-exist', {}, okEnv());
    expect(anon.status).toBe(401);
    const res = await app.request(
      '/api/does-not-exist',
      { headers: { cookie: await authCookie() } },
      okEnv(),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  it('sets security headers on every response', async () => {
    for (const path of ['/api/health', '/api/does-not-exist']) {
      const res = await app.request(path, {}, okEnv());
      expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('strict-transport-security')).toContain('max-age=');
      expect(res.headers.get('x-frame-options')).toBeTruthy();
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    }
  });

  it('does not enable CORS', async () => {
    const res = await app.request(
      '/api/health',
      { headers: { Origin: 'https://evil.example' } },
      okEnv(),
    );
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('#74 · trip calls from a build older than the data (426)', () => {
  // #79 raised the minimum to 2: a build with no header counts as 1 and is refused now.
  it('a build sent before the header existed (no x-data-version) is refused with upgrade', async () => {
    const res = await app.request(
      '/api/trips',
      { headers: { cookie: await authCookie() } },
      okEnv(),
    );
    expect(res.status).toBe(426);
  });

  it('a version below the minimum or a non-number is refused, the minimum is accepted', async () => {
    const old = await app.request(
      '/api/trips',
      {
        headers: {
          cookie: await authCookie(),
          'x-data-version': String(MIN_CLIENT_DATA_VERSION - 1),
        },
      },
      okEnv(),
    );
    expect(old.status).toBe(426);
    expect(await old.json()).toEqual({ error: 'upgrade' });
    const accepted = await app.request(
      '/api/trips',
      {
        headers: { cookie: await authCookie(), 'x-data-version': String(MIN_CLIENT_DATA_VERSION) },
      },
      okEnv(),
    );
    expect(accepted.status).not.toBe(426);
    const junk = await app.request(
      '/api/trips',
      { headers: { cookie: await authCookie(), 'x-data-version': 'abc' } },
      okEnv(),
    );
    expect(junk.status).toBe(426);
    const now = await app.request(
      '/api/trips',
      { headers: { cookie: await authCookie(), 'x-data-version': '1' } },
      okEnv(),
    );
    expect(now.status).toBe(426);
  });

  it('an expired session still gets 401 on trip calls (so the app logs out), not 426', async () => {
    const res = await app.request('/api/trips', {}, okEnv());
    expect(res.status).toBe(401);
  });

  it('auth and /api/me are not gated', async () => {
    const me = await app.request('/api/me', { headers: { cookie: await authCookie() } }, okEnv());
    expect(me.status).not.toBe(426);
    const login = await app.request('/api/auth/login', { method: 'POST' }, okEnv());
    expect(login.status).not.toBe(426);
  });
});

describe('GET /api/geo/resolve — VietMap → Goong → Photon (review #92)', () => {
  const SHARE =
    'https://maps.google.com/?q=Meek+Home,+44+Khe+Sanh,+Xu%C3%A2n+H%C6%B0%C6%A1ng+-+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng&ftid=0x1:0x2';
  const KEYS = { VIETMAP_API_KEY: 'vm-key', GOONG_API_KEY: 'gg-key' };
  /** Auth rows from the usual mock; geo_quota on a real SQLite with the migrations. */
  const geoEnv = () => {
    const base = okEnv();
    const real = fakeD1();
    const DB = {
      prepare: (sql: string) => (sql.includes('geo_quota') ? real : base.DB).prepare(sql),
      batch: (stmts: D1PreparedStatement[]) => real.batch(stmts),
    } as unknown as D1Database;
    return { ...base, ...KEYS, DB } as unknown as Env;
  };
  const resolveWith = async (env: Env, link = SHARE) =>
    app.request(
      `/api/geo/resolve?url=${encodeURIComponent(link)}`,
      { headers: { cookie: await authCookie() } },
      env,
    );
  type Route = (url: string, signal?: AbortSignal) => Response | Promise<Response>;
  const route = (r: Route) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      return r(url, init?.signal ?? undefined);
    });
  const calls = (m: ReturnType<typeof route>, host: string) =>
    m.mock.calls.map(([u]) => String(u)).filter((u) => u.includes(host));
  const empty = (url: string) =>
    url.includes('photon')
      ? Response.json({ features: [] })
      : url.includes('goong')
        ? Response.json({ results: [] })
        : Response.json([]);

  it('a database without geo_quota (migration not applied) still answers 200 via the chain', async () => {
    const m = route(empty);
    // okEnv's DB has no run(): every quota write throws.
    const res = await resolveWith({ ...okEnv(), ...KEYS } as unknown as Env);
    expect(res.status).toBe(200);
    expect(calls(m, 'photon').length).toBeGreaterThan(0);
  });

  it('Goong is asked once per paste, on a name variant, never the address', async () => {
    const m = route(empty);
    expect((await resolveWith(geoEnv())).status).toBe(200);
    const goong = calls(m, 'rsapi.goong.io');
    expect(goong).toHaveLength(1);
    expect(new URL(goong[0]!).searchParams.get('address')).toMatch(/^Meek Home/);
  });

  it('VietMap answering [] does not hide a Photon outage: the run is partial', async () => {
    route((url) => (url.includes('photon') ? new Response('busy', { status: 503 }) : empty(url)));
    const body = (await (await resolveWith(geoEnv())).json()) as { partial?: boolean };
    expect(body.partial).toBe(true);
  });

  it('a VietMap outage is not a partial run while Photon still answers', async () => {
    route((url) => (url.includes('vietmap') ? new Response('down', { status: 503 }) : empty(url)));
    const body = (await (await resolveWith(geoEnv())).json()) as { partial?: boolean };
    expect(body.partial).toBeUndefined();
  });

  it("a stalled VietMap never takes Goong's time: Goong is asked on that same variant", async () => {
    let searches = 0;
    const m = route((url, signal) => {
      // VietMap stalls on its 2nd query (the first name variant) until its window ends.
      if (url.includes('vietmap') && url.includes('/search/') && ++searches === 2)
        return new Promise<Response>((_, reject) =>
          signal?.addEventListener('abort', () => reject(signal.reason)),
        );
      return empty(url);
    });
    expect((await resolveWith(geoEnv())).status).toBe(200);
    const goong = calls(m, 'rsapi.goong.io');
    expect(goong).toHaveLength(1);
    // The first name variant (name + town), not left over for the plain name.
    expect(new URL(goong[0]!).searchParams.get('address')).not.toBe('Meek Home');
    expect(new URL(goong[0]!).searchParams.get('address')).toMatch(/^Meek Home /);
  }, 10_000);

  it('VietMap and Goong stalling on every variant still leave each variant its Photon query', async () => {
    const m = route((url, signal) =>
      url.includes('vietmap') || url.includes('goong')
        ? new Promise<Response>((_, reject) =>
            signal?.addEventListener('abort', () => reject(signal.reason)),
          )
        : empty(url),
    );
    expect((await resolveWith(geoEnv())).status).toBe(200);
    // Before: one variant could spend ~5 s on VietMap + Goong, and the name variants
    // never reached Photon within the 8 s budget.
    expect(calls(m, 'photon')).toHaveLength(3);
  }, 15_000);

  const photonHit = (name: string, lat: number, lng: number) =>
    Response.json({
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lng, lat] },
          properties: { name, city: 'Đà Lạt', state: 'Lâm Đồng' },
        },
      ],
    });
  const vietmapHit = (name: string, display: string, lat: number, lng: number) => (url: string) =>
    url.includes('/search/')
      ? Response.json([{ ref_id: 'r1' }])
      : Response.json({ name, display, lat, lng });

  it("a chain link with no street: VietMap's single top hit is a suggestion, never sure", async () => {
    const CHAIN =
      'https://maps.google.com/?q=Highlands+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t&ftid=0x1:0x3';
    const branch = vietmapHit(
      'Highlands Coffee',
      'Highlands Coffee, Phường 1, Đà Lạt',
      11.94,
      108.44,
    );
    route((url) => (url.includes('vietmap') ? branch(url) : empty(url)));
    const body = (await (await resolveWith(geoEnv(), CHAIN)).json()) as {
      place?: unknown;
      candidates?: unknown[];
    };
    expect(body.place).toBeUndefined();
    expect(body.candidates).toHaveLength(1);
  });

  it('the page pin wins: the text search stops, Goong is never asked', async () => {
    const LINK =
      'https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2!3m1!1s0x0:0x1?q=Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t';
    const m = route(async (url) => {
      if (url.startsWith('https://www.google.com/maps/place/'))
        return new Response('<html>"!1s0x0:0x1!3d11.93801!4d108.45976"</html>', {
          headers: { 'content-type': 'text/html' },
        });
      if (url.includes('vietmap')) await new Promise((r) => setTimeout(r, 50));
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv(), LINK)).json()) as { place?: unknown };
    expect(body.place).toMatchObject({ lat: 11.93801, lng: 108.45976 });
    await new Promise((r) => setTimeout(r, 100)); // let the stopped search wind down
    expect(calls(m, 'rsapi.goong.io')).toHaveLength(0);
  });

  it('a /place/<name> link without ?q= or coordinates is searched by its name (PR #96 review)', async () => {
    const LINK =
      'https://www.google.com/maps/place/Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng';
    const m = route((url) =>
      url.startsWith('https://www.google.com/maps/place/')
        ? new Response('<html>no pin</html>', { headers: { 'content-type': 'text/html' } })
        : url.includes('photon')
          ? photonHit('Win Villa Coffee', 11.938, 108.459)
          : empty(url),
    );
    const body = (await (await resolveWith(geoEnv(), LINK)).json()) as { place?: unknown };
    // Before: no ?q= → no text search; the page had no pin → nothing found.
    expect(calls(m, 'photon').length).toBeGreaterThan(0);
    expect(body.place).toMatchObject({ name: 'Win Villa Coffee', lat: 11.938, lng: 108.459 });
  });

  it('a lone page pin keeps another name a few metres away pickable (isTwin, PR #96 review)', async () => {
    const LINK =
      'https://www.google.com/maps/place/Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng';
    route((url) =>
      url.startsWith('https://www.google.com/maps/place/')
        ? new Response('<html>"!3d11.93801!4d108.45976"</html>', {
            headers: { 'content-type': 'text/html' },
          })
        : url.includes('photon')
          ? photonHit('Cafe Win Villa', 11.93814, 108.45976) // ~14 m from the pin
          : empty(url),
    );
    const body = (await (await resolveWith(geoEnv(), LINK)).json()) as {
      place?: unknown;
      candidates?: { name: string }[];
    };
    expect(body.place).toBeUndefined();
    // Before: dropped by distance alone, only the (maybe neighbour's) pin was offered.
    expect(body.candidates?.map((c) => c.name)).toEqual(['Win Villa Coffee', 'Cafe Win Villa']);
  });

  it('a lone page pin while Photon is down: the pin offered, still partial — 10 minutes (PR #96 review)', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    try {
      const LINK =
        'https://www.google.com/maps/place/Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng';
      route((url) =>
        url.startsWith('https://www.google.com/maps/place/')
          ? new Response('<html>"!3d11.93801!4d108.45976"</html>', {
              headers: { 'content-type': 'text/html' },
            })
          : url.includes('photon')
            ? new Response('down', { status: 503 })
            : empty(url),
      );
      const body = (await (await resolveWith(geoEnv(), LINK)).json()) as {
        partial?: boolean;
        candidates?: { lat: number }[];
      };
      // The branch the search would have found may be missing: "try again" (PR #96 review).
      expect(body.partial).toBe(true);
      expect(body.candidates?.[0]).toMatchObject({ lat: 11.93801 });
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=600');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a text search that throws: "try again" with the link name, never cached (PR #96 review)', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const LINK =
        'https://www.google.com/maps/place/Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t,+L%C3%A2m+%C4%90%E1%BB%93ng';
      route(empty);
      // Something inside locateByText fails (AbortSignal.any is only used there).
      vi.spyOn(AbortSignal, 'any').mockImplementation(() => {
        throw new Error('boom');
      });
      const res = await resolveWith(geoEnv(), LINK);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        query?: string;
        candidates?: unknown[];
        partial?: boolean;
      };
      // Before: { url, partial } → the app said "this link has no name or coordinates".
      expect(body).toMatchObject({ query: 'Win Villa Coffee', candidates: [], partial: true });
      expect(store.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('VietMap down and Photon suggestions only: cached a day, not 30', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    try {
      route((url) =>
        url.includes('vietmap')
          ? new Response('down', { status: 503 })
          : url.includes('photon')
            ? photonHit('Meek Home', 11.938, 108.459)
            : empty(url),
      );
      const body = (await (await resolveWith(geoEnv())).json()) as { candidates?: unknown[] };
      expect(body.candidates?.length).toBeGreaterThan(0);
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=86400');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  const NAMED =
    'https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2?q=Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t';
  const withCache = async (run: (store: Map<string, Response>) => Promise<void>) => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    try {
      await run(store);
    } finally {
      vi.unstubAllGlobals();
    }
  };
  const ttl = (store: Map<string, Response>) =>
    [...store.values()][0]!.headers.get('cache-control');

  it('a sure text answer is kept 30 days even when the Google page went unanswered (PR #96)', async () => {
    await withCache(async (store) => {
      route((url) =>
        url.startsWith('https://www.google.com/maps/place/')
          ? new Response('busy', { status: 503 })
          : url.includes('photon')
            ? photonHit('Win Villa Coffee', 11.93801, 108.45976)
            : empty(url),
      );
      const body = (await (await resolveWith(geoEnv(), NAMED)).json()) as { place?: unknown };
      expect(body.place).toMatchObject({ lat: 11.93801, lng: 108.45976 });
      expect(ttl(store)).toBe('public, max-age=2592000');
    });
  });

  it('a consent redirect is never fetched; its suggestions are kept a day, consent may pass (PR #96)', async () => {
    await withCache(async (store) => {
      const two = Response.json({
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [108.45976, 11.93801] },
            properties: { name: 'Win Villa Coffee', city: 'Đà Lạt' },
          },
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [108.43, 11.95] },
            properties: { name: 'Win Villa Coffee', city: 'Đà Lạt' },
          },
        ],
      });
      const m = route((url) =>
        url.startsWith('https://www.google.com/maps/place/')
          ? new Response(null, {
              status: 302,
              headers: { location: 'https://consent.google.com/ml?continue=x' },
            })
          : url.includes('photon')
            ? two.clone()
            : empty(url),
      );
      const body = (await (await resolveWith(geoEnv(), NAMED)).json()) as {
        candidates?: unknown[];
      };
      expect(body.candidates?.length).toBe(2); // two branches: suggestions, not sure
      expect(calls(m, 'consent.google')).toHaveLength(0);
      expect(ttl(store)).toBe('public, max-age=86400');
    });
  });

  it('a link with no town never asks the billed Goong: it could not be sure (PR #96)', async () => {
    const m = route((url) =>
      url.startsWith('https://www.google.com/maps/place/')
        ? new Response('<html>no pin</html>', { headers: { 'content-type': 'text/html' } })
        : empty(url),
    );
    // The text search reads `q`: a town-less query, VietMap not sure → Goong would be next.
    const res = await resolveWith(
      geoEnv(),
      'https://www.google.com/maps/place/Ph%E1%BB%9F+Th%C3%ACn/data=!4m2?q=Ph%E1%BB%9F+Th%C3%ACn',
    );
    expect(calls(m, 'goong')).toHaveLength(0);
    expect(calls(m, 'vietmap').length).toBeGreaterThan(0); // the text search did run
    expect(res.status).toBe(200);
  });

  it('the same place from VietMap and Photon a few metres apart is offered once', async () => {
    const meek = vietmapHit('Meek Home', 'Meek Home, Đà Lạt', 11.94231, 108.43812);
    route((url) =>
      url.includes('vietmap')
        ? meek(url)
        : url.includes('photon')
          ? photonHit('Meek Home', 11.94229, 108.43815)
          : empty(url),
    );
    const body = (await (await resolveWith(geoEnv())).json()) as { candidates?: unknown[] };
    expect(body.candidates).toHaveLength(1);
  });

  it("a link with a street: VietMap's top hit on that street but with another name is not sure", async () => {
    const other = vietmapHit('Phở Hồng', '12 Khe Sanh, Xuân Hương - Đà Lạt', 11.9401, 108.4551);
    route((url) => (url.includes('vietmap') ? other(url) : empty(url)));
    const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
    expect(body.place).toBeUndefined();
  });

  it('a sure place stays cached 30 days even when VietMap was down on that run', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    try {
      route((url) =>
        url.includes('vietmap')
          ? new Response('down', { status: 503 })
          : url.includes('photon')
            ? Response.json({
                features: [
                  {
                    type: 'Feature',
                    geometry: { type: 'Point', coordinates: [108.459, 11.938] },
                    properties: { name: 'Meek Home', street: 'Khe Sanh', city: 'Đà Lạt' },
                  },
                ],
              })
            : empty(url),
      );
      const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
      expect(body.place).toBeDefined();
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=2592000');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('two different places a few metres apart both stay pickable', async () => {
    route((url) =>
      url.includes('photon')
        ? Response.json({
            features: [
              ['Meek Home Garden', 11.94231],
              ['Meek Home Cafe', 11.94234],
            ].map(([name, lat]) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [108.43812, lat] },
              properties: { name, city: 'Đà Lạt' },
            })),
          })
        : empty(url),
    );
    const body = (await (await resolveWith(geoEnv())).json()) as { candidates?: unknown[] };
    expect(body.candidates).toHaveLength(2);
  });

  it('a slow VietMap never cuts Photon short: Photon keeps its full 2 s', async () => {
    let first = { vietmap: true, photon: true };
    // Like a real fetch: a delay that the request's signal can cut short.
    const after = (ms: number, signal?: AbortSignal) =>
      new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, ms);
        signal?.addEventListener('abort', () => {
          clearTimeout(t);
          reject(signal.reason);
        });
      });
    route(async (url, signal) => {
      if (url.includes('vietmap') && first.vietmap) {
        first.vietmap = false;
        await after(1100, signal); // then answers nothing
      }
      if (url.includes('photon') && first.photon) {
        first.photon = false;
        await after(1500, signal); // slower than what 2.5 - 1.1 s used to leave it
      }
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv())).json()) as { partial?: boolean };
    expect(body.partial).toBeUndefined();
    first = { vietmap: false, photon: false };
  }, 10_000);

  it('a missing geo_quota table: VN geocoders not consulted, so a non-sure answer is kept a day', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      route((url) =>
        url.includes('photon') ? photonHit('Meek Home', 11.938, 108.459) : empty(url),
      );
      // okEnv's DB has no run(): every quota write fails, as with migration 0007 missing.
      const res = await resolveWith({ ...okEnv(), ...KEYS } as unknown as Env);
      expect(((await res.json()) as { candidates?: unknown[] }).candidates?.length).toBe(1);
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=86400');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the same name a few metres apart across a rounding boundary is offered once', async () => {
    const meek = vietmapHit('Meek Home', 'Meek Home, Đà Lạt', 11.94044, 108.43812);
    route((url) =>
      url.includes('vietmap')
        ? meek(url)
        : url.includes('photon')
          ? photonHit('Meek Home', 11.94046, 108.43812) // 2 m away, other 4-decimal cell
          : empty(url),
    );
    const body = (await (await resolveWith(geoEnv())).json()) as { candidates?: unknown[] };
    expect(body.candidates).toHaveLength(1);
  });

  it("Goong's lone result for a chain with no street is a suggestion, never sure", async () => {
    const CHAIN =
      'https://maps.google.com/?q=Highlands+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t&ftid=0x1:0x3';
    route((url) =>
      url.includes('goong')
        ? Response.json({
            results: [
              {
                name: 'Highlands Coffee',
                formatted_address: 'Phường 1, Đà Lạt',
                geometry: { location: { lat: 11.94, lng: 108.44 } },
              },
            ],
          })
        : empty(url),
    );
    const body = (await (await resolveWith(geoEnv(), CHAIN)).json()) as {
      place?: unknown;
      candidates?: unknown[];
    };
    expect(body.place).toBeUndefined();
    expect(body.candidates).toHaveLength(1);
  });

  it('VietMap refused once (key, cap) is not asked again in the same paste', async () => {
    const m = route((url) =>
      url.includes('vietmap') ? new Response('no', { status: 401 }) : empty(url),
    );
    expect((await resolveWith(geoEnv())).status).toBe(200);
    expect(calls(m, 'vietmap')).toHaveLength(1);
  });

  it('Goong at its cap is not tried again on the next name variant (no more D1 writes)', async () => {
    const base = okEnv();
    const real = fakeD1();
    const month = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
    await real
      .prepare('INSERT INTO geo_quota (provider, period, used) VALUES (?, ?, ?)')
      .bind('goong', month, 500)
      .run();
    let quotaWrites = 0;
    const DB = {
      prepare: (sql: string) => {
        if (!sql.includes('geo_quota')) return base.DB.prepare(sql);
        quotaWrites++;
        return real.prepare(sql);
      },
      batch: (stmts: D1PreparedStatement[]) => real.batch(stmts),
    } as unknown as D1Database;
    const m = route(empty);
    const env = { ...base, GOONG_API_KEY: 'gg-key', DB } as unknown as Env;
    expect((await resolveWith(env)).status).toBe(200);
    expect(calls(m, 'goong')).toHaveLength(0);
    expect(quotaWrites).toBe(1); // one refused month reservation, then never again
  });

  it('Photon is not sent when VietMap is sure within the hedge delay', async () => {
    const meek = vietmapHit('Meek Home', '44 Khe Sanh, Xuân Hương - Đà Lạt', 11.938, 108.459);
    const m = route((url) => (url.includes('vietmap') ? meek(url) : empty(url)));
    const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
    expect(body.place).toBeDefined();
    await new Promise((r) => setTimeout(r, 600)); // past the hedge delay
    expect(calls(m, 'photon')).toHaveLength(0);
  });

  it('a Photon request already sent is aborted once another source is sure', async () => {
    let photonAborted = false;
    const meek = vietmapHit('Meek Home', '44 Khe Sanh, Xuân Hương - Đà Lạt', 11.938, 108.459);
    route(async (url, signal) => {
      if (url.includes('vietmap')) {
        await new Promise((r) => setTimeout(r, 700)); // after the hedge: Photon is in flight
        return meek(url);
      }
      if (url.includes('photon'))
        return new Promise<Response>((_, reject) =>
          signal?.addEventListener('abort', () => {
            photonAborted = true;
            reject(signal.reason);
          }),
        );
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
    expect(body.place).toBeDefined();
    expect(photonAborted).toBe(true);
  });

  const WIN = 'https://maps.google.com/?q=Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t&ftid=0x1:0x4';

  it('one spot from VietMap and Photon a few metres apart is one place: Photon stays sure', async () => {
    // 11.94044 / 11.94046 round to different 4-decimal cells, ~2 m apart.
    const win = vietmapHit('Win Villa Coffee', 'Win Villa Coffee, Đà Lạt', 11.94044, 108.45049);
    route((url) =>
      url.includes('vietmap')
        ? win(url)
        : url.includes('photon')
          ? photonHit('Win Villa Coffee', 11.94046, 108.45049)
          : empty(url),
    );
    const body = (await (await resolveWith(geoEnv(), WIN)).json()) as { place?: unknown };
    expect(body.place).toMatchObject({ lat: 11.94046, lng: 108.45049 });
  });

  it("Photon's sure answer is not kept waiting behind a slow VietMap", async () => {
    let vietmapAbort: string | undefined;
    route((url, signal) => {
      if (url.includes('vietmap'))
        return new Promise<Response>((_, reject) =>
          signal?.addEventListener('abort', () => {
            vietmapAbort = (signal.reason as Error).name;
            reject(signal.reason);
          }),
        );
      return url.includes('photon') ? photonHit('Win Villa Coffee', 11.94, 108.45) : empty(url);
    });
    const body = (await (await resolveWith(geoEnv(), WIN)).json()) as { place?: unknown };
    expect(body.place).toBeDefined();
    // Cut short (AbortError), not left to run out its window (TimeoutError): no wall clock.
    expect(vietmapAbort).toBe('AbortError');
  });

  it('VietMap unanswered once (outage) is not asked again in the same paste', async () => {
    const m = route((url) =>
      url.includes('vietmap') ? new Response('down', { status: 503 }) : empty(url),
    );
    expect((await resolveWith(geoEnv())).status).toBe(200);
    expect(calls(m, 'vietmap')).toHaveLength(1);
  });

  it("Goong's window opens after its quota writes: a slow D1 does not keep it from being sent", async () => {
    const base = okEnv();
    const real = fakeD1();
    const slow = <T>(p: Promise<T>) => new Promise<T>((r) => setTimeout(() => r(p), 150));
    const DB = {
      prepare: (sql: string) => {
        if (!sql.includes('geo_quota')) return base.DB.prepare(sql);
        const st = real.prepare(sql);
        return { bind: (...a: unknown[]) => ({ run: () => slow(st.bind(...a).run()) }) };
      },
      batch: (stmts: D1PreparedStatement[]) => real.batch(stmts),
    } as unknown as D1Database;
    const m = route(empty);
    const env = { ...base, GOONG_API_KEY: 'gg-key', DB } as unknown as Env;
    expect((await resolveWith(env)).status).toBe(200);
    expect(calls(m, 'rsapi.goong.io')).toHaveLength(1);
  });

  it("Goong's results in other towns do not make its lone town result sure", async () => {
    const CHAIN =
      'https://maps.google.com/?q=Highlands+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t&ftid=0x1:0x3';
    route((url) =>
      url.includes('goong')
        ? Response.json({
            results: [
              {
                name: 'Highlands Coffee',
                formatted_address: 'Phường 1, Đà Lạt',
                geometry: { location: { lat: 11.94, lng: 108.44 } },
              },
              {
                name: 'Highlands Coffee',
                formatted_address: 'Hoàn Kiếm, Hà Nội',
                geometry: { location: { lat: 21.03, lng: 105.85 } },
              },
            ],
          })
        : empty(url),
    );
    const body = (await (await resolveWith(geoEnv(), CHAIN)).json()) as { place?: unknown };
    expect(body.place).toBeUndefined();
  });

  it("VietMap's address-only point a few metres from Photon's is one place: Photon stays sure", async () => {
    // 12 m apart, in different 4-decimal cells; VietMap's place has no name (address only).
    const spot = vietmapHit(
      '12 Khe Sanh, Phường 10, Đà Lạt',
      '12 Khe Sanh, Phường 10, Đà Lạt',
      11.93804,
      108.459,
    );
    route((url) => {
      if (url.includes('vietmap')) return spot(url);
      if (url.includes('photon') && new URL(url).searchParams.get('q')!.startsWith('Meek'))
        return Response.json({
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [108.459, 11.93815] },
              properties: { name: 'Meek Home', street: 'Khe Sanh', city: 'Đà Lạt' },
            },
          ],
        });
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
    expect(body.place).toMatchObject({ lat: 11.93815, lng: 108.459 });
  });

  it("Photon's answer already in still blocks a later VietMap top hit (two branches on the street)", async () => {
    const meek = vietmapHit('Meek Home', 'Khe Sanh, Xuân Hương, Đà Lạt', 11.938, 108.459);
    const twoBranches = Response.json({
      features: [11.938, 11.95].map((lat) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [108.459, lat] },
        properties: { name: 'Meek Home', street: 'Khe Sanh', city: 'Đà Lạt' },
      })),
    });
    route(async (url) => {
      const byName = /[?&](text|q)=Meek/.test(url);
      if (url.includes('vietmap')) {
        if (url.includes('/place/')) return meek(url);
        if (!byName) return Response.json([]);
        await new Promise((r) => setTimeout(r, 900)); // after Photon's hedge has answered
        return meek(url);
      }
      if (url.includes('photon') && byName) return twoBranches.clone();
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
    expect(body.place).toBeUndefined();
  }, 10_000);

  it('a sure text answer far from the lone page pin is only offered, with the pin first (PR #96)', async () => {
    const LINK =
      'https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2?q=Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t';
    route(async (url) => {
      if (url.startsWith('https://www.google.com/maps/place/'))
        return new Response('<html>"!3d11.95!4d108.43"</html>', {
          headers: { 'content-type': 'text/html' },
        });
      if (url.includes('photon')) return photonHit('Win Villa Coffee', 11.93801, 108.45976);
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv(), LINK)).json()) as {
      place?: unknown;
      candidates?: { lat: number }[];
    };
    expect(body.place).toBeUndefined();
    expect(body.candidates?.map((c) => c.lat)).toEqual([11.95, 11.93801]);
  });

  it('far from the lone pin: the text answer is offered under its own address, and busy sources keep it a day (PR #96)', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
    try {
      const LINK =
        'https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2?q=Win+Villa+Coffee,+12+Khe+Sanh,+%C4%90%C3%A0+L%E1%BA%A1t';
      route(async (url) => {
        if (url.startsWith('https://www.google.com/maps/place/'))
          return new Response('<html>"!3d11.95!4d108.43"</html>', {
            headers: { 'content-type': 'text/html' },
          });
        if (url.includes('vietmap')) return new Response('down', { status: 503 });
        if (url.includes('photon'))
          return Response.json({
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [108.45976, 11.93801] },
                properties: {
                  name: 'Win Villa Coffee',
                  housenumber: '12',
                  street: 'Khe Sanh',
                  city: 'Đà Lạt',
                },
              },
            ],
          });
        return empty(url);
      });
      const body = (await (await resolveWith(geoEnv(), LINK)).json()) as {
        place?: unknown;
        candidates?: { lat: number; address?: string }[];
      };
      expect(body.place).toBeUndefined();
      expect(body.candidates).toHaveLength(2);
      const [pin, text] = body.candidates!;
      expect(pin!.lat).toBe(11.95);
      expect(text!.lat).toBe(11.93801);
      expect(text!.address).not.toBe(pin!.address);
      expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=86400');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a lone page pin at the same spot as a sure text answer: the place, at the page pin (PR #96 review)', async () => {
    const LINK =
      'https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2!3m1!1s0x0:0x1?q=Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t';
    route(async (url) => {
      if (url.startsWith('https://www.google.com/maps/place/'))
        return new Response('<html>"!3d11.93805!4d108.45979"</html>', {
          headers: { 'content-type': 'text/html' },
        });
      if (url.includes('photon')) return photonHit('Win Villa Coffee', 11.93801, 108.45976);
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv(), LINK)).json()) as { place?: unknown };
    // Sure (name and town checked), at Google's own point — not the geocoder's ~5 m off.
    expect(body.place).toMatchObject({ name: 'Win Villa Coffee', lat: 11.93805, lng: 108.45979 });
  });

  it('a link whose page has the pin never sends a billed request', async () => {
    const LINK =
      'https://www.google.com/maps/place/Win+Villa+Coffee/data=!4m2!3m1!1s0x0:0x1?q=Win+Villa+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t';
    const m = route(async (url) => {
      if (url.startsWith('https://www.google.com/maps/place/')) {
        await new Promise((r) => setTimeout(r, 300));
        return new Response('<html>"!1s0x0:0x1!3d11.93801!4d108.45976"</html>', {
          headers: { 'content-type': 'text/html' },
        });
      }
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv(), LINK)).json()) as { place?: unknown };
    expect(body.place).toMatchObject({ lat: 11.93801, lng: 108.45976 });
    await new Promise((r) => setTimeout(r, 100));
    expect(calls(m, 'vietmap')).toHaveLength(0);
    expect(calls(m, 'goong')).toHaveLength(0);
  });

  const meekAt = (lat: number) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [108.459, lat] },
    properties: { name: 'Meek Home', street: 'Khe Sanh', city: 'Đà Lạt' },
  });

  it("another source's differently named point 13 m away does not block Photon's sure answer", async () => {
    const other = vietmapHit('Tiệm Bánh Mây', '40 Khe Sanh, Xuân Hương, Đà Lạt', 11.938, 108.459);
    route((url) => {
      if (url.includes('vietmap')) return other(url);
      if (url.includes('photon') && new URL(url).searchParams.get('q')!.startsWith('Meek'))
        return Response.json({ features: [meekAt(11.93812)] });
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
    expect(body.place).toMatchObject({ lat: 11.93812 });
  });

  it('on the address variant VietMap is waited for, not cut short by an early Photon', async () => {
    const vm = vietmapHit('44 Khe Sanh', '44 Khe Sanh, Xuân Hương, Đà Lạt', 11.9402, 108.459);
    route(async (url) => {
      if (url.includes('vietmap')) {
        if (url.includes('/search/')) await new Promise((r) => setTimeout(r, 800));
        return vm(url);
      }
      if (url.includes('photon') && new URL(url).searchParams.get('q')!.startsWith('44'))
        return Response.json({
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [108.459, 11.938] },
              properties: { name: 'Nhà 44', housenumber: '44', street: 'Khe Sanh', city: 'Đà Lạt' },
            },
          ],
        });
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv())).json()) as { place?: unknown };
    expect(body.place).toMatchObject({ lat: 11.9402 });
  }, 10_000);

  it("a suggestion is offered by its name, not by another source's address-only twin", async () => {
    const spot = vietmapHit(
      '12 Khe Sanh, Phường 10, Đà Lạt',
      '12 Khe Sanh, Phường 10, Đà Lạt',
      11.93807,
      108.459,
    );
    route((url) => {
      if (url.includes('vietmap')) return spot(url);
      if (url.includes('photon') && new URL(url).searchParams.get('q')!.startsWith('Meek'))
        return Response.json({ features: [meekAt(11.938), meekAt(11.95)] }); // two branches
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv())).json()) as {
      place?: unknown;
      candidates?: { name: string; lat: number }[];
    };
    expect(body.place).toBeUndefined();
    const names = body.candidates!.map((c) => c.name);
    expect(names).not.toContain('12 Khe Sanh, Phường 10, Đà Lạt');
    expect(body.candidates).toContainEqual(
      expect.objectContaining({ name: 'Meek Home', lat: 11.938 }),
    );
  });

  it('a slow page that runs VietMap out of time on one variant does not drop it for the paste', async () => {
    const SLOW =
      'https://www.google.com/maps/place/Meek+Home/?q=Meek+Home,+44+Khe+Sanh,+%C4%90%C3%A0+L%E1%BA%A1t';
    const m = route(async (url) => {
      if (url.startsWith('https://www.google.com/maps/place/')) {
        await new Promise((r) => setTimeout(r, 2100)); // past the page's 2 s: unanswered
        return new Response('<html>no pin</html>', { headers: { 'content-type': 'text/html' } });
      }
      return empty(url);
    });
    expect((await resolveWith(geoEnv(), SLOW)).status).toBe(200);
    // The address variant had < 600 ms left for VietMap; a name variant still asks it.
    expect(calls(m, 'vietmap').length).toBeGreaterThan(0);
  }, 15_000);

  it('one place from two sources 20 m apart under one name is offered once', async () => {
    const CHAIN =
      'https://maps.google.com/?q=Highlands+Coffee,+%C4%90%C3%A0+L%E1%BA%A1t&ftid=0x1:0x3';
    const branch = vietmapHit(
      'Highlands Coffee',
      'Highlands Coffee, Phường 1, Đà Lạt',
      11.94,
      108.44,
    );
    route((url) => {
      if (url.includes('vietmap')) return branch(url);
      if (url.includes('photon'))
        return Response.json({
          features: [11.94018, 11.96].map((lat) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [108.44, lat] },
            properties: { name: 'Highlands Coffee', city: 'Đà Lạt' },
          })),
        });
      return empty(url);
    });
    const body = (await (await resolveWith(geoEnv(), CHAIN)).json()) as {
      place?: unknown;
      candidates?: unknown[];
    };
    expect(body.place).toBeUndefined();
    expect(body.candidates).toHaveLength(2); // 11.94 / 11.94018 (20 m) once, 11.96 apart
  });

  it('a slow page leaves VietMap its own window on the address variant', async () => {
    const SLOW =
      'https://www.google.com/maps/place/Meek+Home/?q=Meek+Home,+44+Khe+Sanh,+%C4%90%C3%A0+L%E1%BA%A1t';
    const m = route(async (url) => {
      if (url.startsWith('https://www.google.com/maps/place/')) {
        await new Promise((r) => setTimeout(r, 2100)); // past the page's 2 s: unanswered
        return new Response('<html>no pin</html>', { headers: { 'content-type': 'text/html' } });
      }
      return empty(url);
    });
    expect((await resolveWith(geoEnv(), SLOW)).status).toBe(200);
    const texts = calls(m, 'vietmap').map((u) => new URL(u).searchParams.get('text'));
    expect(texts.some((t) => t?.startsWith('44 Khe Sanh'))).toBe(true);
  }, 15_000);

  it('VietMap short of time once (a slow D1 write) is asked again on the next variant', async () => {
    const base = okEnv();
    const real = fakeD1();
    let inserts = 0;
    const DB = {
      prepare: (sql: string) => {
        if (!sql.includes('geo_quota')) return base.DB.prepare(sql);
        if (!sql.startsWith('INSERT') || ++inserts > 1) return real.prepare(sql);
        // The first reservation outlasts VietMap's 1.2 s window.
        return {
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
                  1500,
                ),
              ),
          }),
        };
      },
      batch: (stmts: D1PreparedStatement[]) => real.batch(stmts),
    } as unknown as D1Database;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = route(empty);
    const env = { ...base, VIETMAP_API_KEY: 'vm-key', DB } as unknown as Env;
    expect((await resolveWith(env)).status).toBe(200);
    expect(calls(m, 'vietmap').length).toBeGreaterThan(0);
  }, 15_000);

  it('a neighbour in the same building never hides the place itself from "sure"', async () => {
    route((url) =>
      url.includes('photon')
        ? Response.json({
            features: [
              ['Tiệm Hoa Lan', 11.94],
              ['Win Villa Coffee', 11.94004], // 4 m away
            ].map(([name, lat]) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [108.45, lat] },
              properties: { name, city: 'Đà Lạt' },
            })),
          })
        : empty(url),
    );
    const body = (await (await resolveWith(geoEnv(), WIN)).json()) as { place?: unknown };
    expect(body.place).toMatchObject({ lat: 11.94004 });
  });
});
