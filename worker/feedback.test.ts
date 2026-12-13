import { afterEach, describe, expect, it, vi } from 'vitest';
import app from './index';
import { FEEDBACK_LABEL, FEEDBACK_REPO, feedbackIssue } from './feedback';
import { feedbackKey, hit, sweepExpired, unhit } from './auth/rateLimit';
import { testEnv } from './testutil';

/** Issue #99: "Góp ý / Báo lỗi" → POST /api/feedback → a GitHub issue. */
const INVITE = 'test-invite-code';
const PASSWORD = 'mat-khau-that-la-dai-123';
const same = { origin: 'https://example.com', host: 'example.com' };

const env = (token: string | null = 'gh-test-token') =>
  ({
    ...testEnv({ INVITE_CODE: INVITE }),
    ...(token ? { GITHUB_FEEDBACK_TOKEN: token } : {}),
  }) as unknown as Env;

async function signedIn(e: Env, username = 'alice') {
  const res = await app.request(
    '/api/auth/register',
    {
      method: 'POST',
      headers: same,
      body: JSON.stringify({ username, password: PASSWORD, code: INVITE }),
    },
    e,
  );
  expect(res.status).toBe(201);
  return res.headers.get('set-cookie')!.split(';')[0]!;
}

const report = {
  type: 'bug',
  description: 'Bấm Xuất Excel thì không tải file nào về. Thử lại vẫn vậy.',
  version: 'v0.9.4',
  tech: {
    browser: 'Mozilla/5.0 (Linux; Android 15)',
    screen: '360×780',
    display: '1080×2400 · 2.625×',
    build: 'a1b2c3d',
    installed: true,
    route: '/trip/…',
    online: true,
    sync: 'Đã lưu',
    pendingUpdate: false,
    errors: ['TypeError: x is undefined · at itineraryXlsx'],
  },
};

const send = (e: Env, cookie: string | undefined, body: unknown = report) =>
  app.request(
    '/api/feedback',
    {
      method: 'POST',
      headers: { ...same, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    },
    e,
  );

const githubOk = () =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 201 }));

afterEach(() => vi.restoreAllMocks());

describe('POST /api/feedback', () => {
  it('opens a GitHub issue in the app repo, labelled, with the token and no cookie', async () => {
    const e = env();
    const cookie = await signedIn(e);
    const fetchMock = githubOk();
    const res = await send(e, cookie);
    expect(res.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`https://api.github.com/repos/${FEEDBACK_REPO}/issues`);
    const headers = init!.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer gh-test-token');
    expect(headers['user-agent']).toBeTruthy();
    expect(headers.cookie).toBeUndefined();
    const issue = JSON.parse(init!.body as string) as {
      title: string;
      body: string;
      labels: string[];
    };
    expect(issue.title).toBe('[Báo lỗi] Bấm Xuất Excel thì không tải file nào về.');
    expect(issue.labels).toEqual([FEEDBACK_LABEL, 'bug']);
    expect(issue.body).toContain('alice');
    expect(issue.body).toContain('v0.9.4');
    expect(issue.body).toContain('Bản build: a1b2c3d');
    expect(issue.body).toContain('Khung hiển thị: 360×780 · PWA đã cài');
    expect(issue.body).toContain('Màn hình thật: 1080×2400 · 2.625×');
    expect(issue.body).toContain('Bản mới đang chờ: không');
    expect(issue.body).toContain('đồng bộ: Đã lưu');
    expect(issue.body).toMatch(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(giờ VN\)/);
    expect(issue.body).toContain('- TypeError: x is undefined · at itineraryXlsx');
  });

  it('a report from a tab on an older build says what it does not know, and a waiting build', async () => {
    const e = env();
    const cookie = await signedIn(e);
    const fetchMock = githubOk();
    await send(e, cookie, {
      ...report,
      tech: { ...report.tech, build: undefined, display: undefined, pendingUpdate: undefined },
    });
    const old = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string) as { body: string };
    expect(old.body).toContain('Bản build: không rõ (báo cáo từ bản cũ)');
    expect(old.body).toContain('Màn hình thật: không rõ');
    expect(old.body).toContain('Bản mới đang chờ: không rõ');
    fetchMock.mockClear();
    await send(e, cookie, { ...report, tech: { ...report.tech, pendingUpdate: true } });
    const waiting = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string) as { body: string };
    expect(waiting.body).toContain('Bản mới đang chờ: có');
  });

  it('a suggestion gets only the report label', async () => {
    const e = env();
    const cookie = await signedIn(e);
    const fetchMock = githubOk();
    await send(e, cookie, { ...report, type: 'idea', description: 'Muốn chia tiền theo nhóm' });
    const issue = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string) as {
      title: string;
      labels: string[];
    };
    expect(issue.title).toBe('[Góp ý] Muốn chia tiền theo nhóm');
    expect(issue.labels).toEqual([FEEDBACK_LABEL]);
  });

  it('needs a session', async () => {
    const fetchMock = githubOk();
    const res = await send(env(), undefined);
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an empty or too long description, unless a crash is attached', async () => {
    const e = env();
    const cookie = await signedIn(e);
    const fetchMock = githubOk();
    expect((await send(e, cookie, { ...report, description: '   ' })).status).toBe(400);
    expect((await send(e, cookie, { ...report, description: 'x'.repeat(2001) })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    const crash = { ...report, description: '', crash: 'TypeError: boom' };
    expect((await send(e, cookie, crash)).status).toBe(201);
  });

  it('without a configured token says 503 and spends nothing', async () => {
    const e = env(null);
    const cookie = await signedIn(e);
    const fetchMock = githubOk();
    for (let i = 0; i < 6; i++) expect((await send(e, cookie)).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows 5 reports per user per hour, then 429; another user is not affected', async () => {
    const e = env();
    const alice = await signedIn(e, 'alice');
    const bob = await signedIn(e, 'bob');
    const fetchMock = githubOk();
    for (let i = 0; i < 5; i++) expect((await send(e, alice)).status).toBe(201);
    expect((await send(e, alice)).status).toBe(429);
    expect((await send(e, bob)).status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('the auth sweep keeps report counters for their whole hour', async () => {
    const e = env();
    const cookie = await signedIn(e);
    githubOk();
    for (let i = 0; i < 5; i++) await send(e, cookie);
    // 20 minutes later a sign-in somewhere sweeps the 15-minute auth rows…
    await sweepExpired(e.DB, Date.now() + 20 * 60 * 1000);
    // …but this user's report budget is still spent.
    expect((await send(e, cookie)).status).toBe(429);
  });

  it('GitHub refusing → 502, unreachable → 504 "maybe sent"; the token never logged', async () => {
    const e = env();
    const cookie = await signedIn(e);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('{}', { status: 422 }));
    expect((await send(e, cookie)).status).toBe(502);
    // A dropped connection may come after GitHub got the request: never "surely failed".
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('network'));
    expect((await send(e, cookie)).status).toBe(504);
    expect(JSON.stringify(log.mock.calls)).not.toContain('gh-test-token');
  });

  it.each([401, 403, 404])(
    'GitHub rejecting the token (%i) is a setup gap: 503, slot given back',
    async (status) => {
      const e = env();
      const cookie = await signedIn(e);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status }));
      for (let i = 0; i < 6; i++) expect((await send(e, cookie)).status).toBe(503);
    },
  );

  it('no answer in time → 504 "maybe sent", and the report stays counted', async () => {
    const e = env();
    const cookie = await signedIn(e);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('slow', 'TimeoutError'));
    for (let i = 0; i < 5; i++) expect((await send(e, cookie)).status).toBe(504);
    expect((await send(e, cookie)).status).toBe(429);
  });

  it('GitHub 5xx may come after the issue was written: 504, the report stays counted', async () => {
    const e = env();
    const cookie = await signedIn(e);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 502 }));
    for (let i = 0; i < 5; i++) expect((await send(e, cookie)).status).toBe(504);
    expect((await send(e, cookie)).status).toBe(429);
  });

  it.each([
    ['429', 429, {}],
    ['403 secondary limit', 403, { 'retry-after': '60' }],
    ['403 quota used up', 403, { 'x-ratelimit-remaining': '0' }],
  ])(
    'GitHub rate limit (%s) is "try later" (502, slot back), not "not enabled"',
    async (_, status, headers) => {
      const e = env();
      const cookie = await signedIn(e);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(globalThis, 'fetch').mockImplementation(
        async () => new Response('{}', { status, headers }),
      );
      for (let i = 0; i < 6; i++) expect((await send(e, cookie)).status).toBe(502);
    },
  );

  it('a 403 that says "rate limit" in its message only is still "try later" (502)', async () => {
    const e = env();
    const cookie = await signedIn(e);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response('{"message":"You have exceeded a secondary rate limit."}', { status: 403 }),
    );
    expect((await send(e, cookie)).status).toBe(502);
  });

  it('a refused (429) send is not counted: a late refund never leaves one too many', async () => {
    const e = env();
    const cookie = await signedIn(e);
    const me = await app.request('/api/auth/me', { headers: { ...same, cookie } }, e);
    const { user } = (await me.json()) as { user: { id: string } };
    githubOk();
    for (let i = 0; i < 5; i++) expect((await send(e, cookie)).status).toBe(201);
    for (let i = 0; i < 3; i++) expect((await send(e, cookie)).status).toBe(429);
    // A report counted earlier is refunded late (GitHub said 422 after these 429s).
    await unhit(e.DB, feedbackKey(user.id), Date.now());
    expect((await send(e, cookie)).status).toBe(201);
    expect((await send(e, cookie)).status).toBe(429);
  });

  it('the GitHub answer body is always released', async () => {
    const e = env();
    const cookie = await signedIn(e);
    const res = new Response('{"number":1}', { status: 201 });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(res);
    expect((await send(e, cookie)).status).toBe(201);
    expect(res.bodyUsed || res.body?.locked === false).toBe(true);
    await expect(res.text()).rejects.toThrow();
  });

  it('unhit leaves a window opened after the count alone (the hour rolled over)', async () => {
    const e = env();
    const key = feedbackKey('u-roll');
    const t0 = Date.now();
    await hit(e.DB, key, 60 * 60 * 1000, t0);
    const t1 = t0 + 60 * 60 * 1000 + 1; // a new window starts with this hit
    expect(await hit(e.DB, key, 60 * 60 * 1000, t1)).toBe(1);
    await unhit(e.DB, key, t0); // the old report fails now: nothing to take back any more
    expect(await hit(e.DB, key, 60 * 60 * 1000, t1 + 1)).toBe(2);
  });

  it('a report GitHub did not create gives its slot back (an outage never locks out)', async () => {
    const e = env();
    const cookie = await signedIn(e);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 422 }));
    for (let i = 0; i < 6; i++) expect((await send(e, cookie)).status).toBe(502);
    githubOk();
    for (let i = 0; i < 5; i++) expect((await send(e, cookie)).status).toBe(201);
    expect((await send(e, cookie)).status).toBe(429);
  });
});

describe('feedbackIssue', () => {
  const now = new Date('2026-12-12T14:04:00Z');

  it('puts user text in fences: no Markdown, HTML or mentions, even with backticks inside', () => {
    const text = 'Hi @owner <img src=x onerror=alert(1)> **bold**\n```\nbreak out?\n```';
    const { body } = feedbackIssue(
      { type: 'bug', description: text, version: 'v0.9.4' },
      'alice',
      now,
    );
    // The fence is longer than the longest backtick run in the text.
    expect(body).toContain(`\`\`\`\`text\n${text}\n\`\`\`\``);
  });

  it('a long first sentence is cut to fit the title', () => {
    const { title } = feedbackIssue(
      { type: 'idea', description: 'a'.repeat(200), version: 'v0.9.4' },
      'alice',
      now,
    );
    expect(title.length).toBeLessThanOrEqual('[Góp ý] '.length + 80);
    expect(title.endsWith('…')).toBe(true);
  });

  it('a crash report without words is titled by the error', () => {
    const { title, body } = feedbackIssue(
      { type: 'bug', description: '', crash: 'TypeError: boom', version: 'v0.9.4' },
      'alice',
      now,
    );
    expect(title).toBe('[Báo lỗi] TypeError: boom');
    expect(body).toContain('## Lỗi vừa gặp');
    expect(body).toContain('_Người gửi không kèm thông tin kỹ thuật._');
  });
});
