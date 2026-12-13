import type { Feedback } from '../src/types/feedbackSchema';

/**
 * Issue #99: an in-app report becomes a GitHub issue in the app's own (private) repo. The
 * token is fine-grained to this repo with Issues read/write only — it cannot touch code.
 */
export const FEEDBACK_REPO = 'Uriii99/travel-planner';
/** The repo's label, spelled as it exists there. */
export const FEEDBACK_LABEL = 'User-report';
const GITHUB_TIMEOUT_MS = 8000;
const TITLE_MAX = 80;

/** First sentence (or line) of the text, on one line, cut to fit an issue title. */
function titleOf(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const first = /^(.+?[.!?])(\s|$)/.exec(flat)?.[1] ?? flat;
  return first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1)}…` : first;
}

/**
 * User text inside a fenced block: GitHub renders it verbatim — no Markdown, no HTML, no
 * @mention notifications. The fence is one backtick longer than any run inside the text.
 */
function fenced(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}text\n${text}\n${fence}`;
}

/** dd/mm/yyyy hh:mm in Vietnam time: reports are read in Hanoi, the UTC stamp stays beside it. */
function vietnamTime(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const at = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${at('day')}/${at('month')}/${at('year')} ${at('hour')}:${at('minute')}`;
}

export function feedbackIssue(
  f: Feedback,
  username: string,
  now: Date,
): { title: string; body: string; labels: string[] } {
  const kind = f.type === 'bug' ? 'Báo lỗi' : 'Góp ý';
  const description = f.description.trim();
  const title = `[${kind}] ${titleOf(description || (f.crash ?? '')) || 'Không có mô tả'}`;
  const parts = [
    '## Mô tả',
    description ? fenced(description) : '_(không có mô tả)_',
    '## Người gửi',
    fenced(`${username} · ${f.version} · ${vietnamTime(now)} (giờ VN) · ${now.toISOString()}`),
  ];
  if (f.crash) parts.push('## Lỗi vừa gặp', fenced(f.crash));
  if (f.tech) {
    const t = f.tech;
    parts.push(
      '## Thông tin kỹ thuật',
      fenced(
        [
          `Bản build: ${t.build ?? 'không rõ (báo cáo từ bản cũ)'}`,
          `Trình duyệt: ${t.browser}`,
          `Khung hiển thị: ${t.screen}${t.installed ? ' · PWA đã cài' : ''}`,
          `Màn hình thật: ${t.display ?? 'không rõ'}`,
          `Đang mở: ${t.route}`,
          `Mạng: ${t.online ? 'online' : 'offline'} · đồng bộ: ${t.sync}`,
          `Bản mới đang chờ: ${t.pendingUpdate === undefined ? 'không rõ' : t.pendingUpdate ? 'có' : 'không'}`,
          `Lỗi gần đây (${t.errors.length}):`,
          ...t.errors.map((e) => `- ${e}`),
        ].join('\n'),
      ),
    );
  } else {
    parts.push('_Người gửi không kèm thông tin kỹ thuật._');
  }
  parts.push('---', '_Gửi từ app qua "Góp ý / Báo lỗi" (issue #99)._');
  const labels = f.type === 'bug' ? [FEEDBACK_LABEL, 'bug'] : [FEEDBACK_LABEL];
  return { title, body: parts.join('\n\n'), labels };
}

/**
 * POST the issue (never logs the token). What happened to one report:
 *  - created  GitHub answered 201
 *  - setup    the token is bad/expired or lacks access (401/403/404): retrying won't help
 *  - failed   another 4xx, rate limits included (429, or a 403 with retry-after,
 *             x-ratelimit-remaining 0 or "rate limit" in its message) — nothing was
 *             created, a later try may work
 *  - unknown  5xx or no answer (timeout, dropped connection): the issue may still exist
 */
export type FeedbackOutcome = 'created' | 'setup' | 'failed' | 'unknown';

export async function createFeedbackIssue(
  token: string,
  issue: { title: string; body: string; labels: string[] },
): Promise<FeedbackOutcome> {
  try {
    const res = await fetch(`https://api.github.com/repos/${FEEDBACK_REPO}/issues`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'content-type': 'application/json',
        // GitHub refuses API calls without a User-Agent.
        'user-agent': 'travel-planner-feedback',
      },
      body: JSON.stringify(issue),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    // A 403 may be a secondary rate limit with no header to tell — only its message says.
    // Every other body is released unread (Workers hold the connection until then).
    const text = res.status === 403 ? await res.text().catch(() => '') : '';
    if (res.status !== 403) await res.body?.cancel().catch(() => {});
    if (res.status === 201) return 'created';
    console.error('feedback: GitHub refused the issue', res.status);
    if (res.status >= 500) return 'unknown';
    const rateLimited =
      res.headers.has('retry-after') ||
      res.headers.get('x-ratelimit-remaining') === '0' ||
      /rate limit/i.test(text);
    if ([401, 403, 404].includes(res.status) && !rateLimited) return 'setup';
    return 'failed';
  } catch (err) {
    const name = err instanceof Error ? err.name : 'error';
    console.error('feedback: GitHub unreachable', name);
    // Without an answer there is no telling whether GitHub got the request: never "failed".
    return 'unknown';
  }
}
