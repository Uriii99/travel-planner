import {
  ChevronDown,
  ChevronUp,
  Lightbulb,
  MessageSquareWarning,
  Send,
  WifiOff,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { api, ApiError, isNetworkError } from '../lib/api';
import {
  errorsLoggedCount,
  readDraft,
  subscribeErrors,
  techInfo,
  writeDraft,
} from '../lib/feedback';
import { APP_VERSION } from '../lib/version';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { INDICATOR_TEXT, type SyncIndicator } from '../store/syncLogic';
import {
  FEEDBACK_LIMIT,
  FEEDBACK_MAX_CHARS,
  FEEDBACK_WINDOW_MS,
  type FeedbackTech,
} from '../types/feedbackSchema';
import { Dialog } from './Dialog';
import { btnPrimary, btnSecondary, INPUT_CLS, pickerCls } from './ui';

type Props = {
  onClose: () => void;
  /** Sent: the caller confirms (toast in the app, a line on the error screen). */
  onSent: () => void;
  /** Opened from the full-app error screen: the error just shown. Type is fixed to "Báo
   *  lỗi" and the description becomes optional. */
  crash?: string;
};

const TYPES = [
  { key: 'bug', label: 'Báo lỗi', Icon: MessageSquareWarning },
  { key: 'idea', label: 'Góp ý', Icon: Lightbulb },
] as const;

function sendErrorText(err: unknown, fromCrash: boolean, expired: boolean): string {
  // The error screen keeps no draft: the text lives only while the dialog is open.
  const kept = fromCrash ? '' : ' Nội dung vẫn được giữ.';
  if (isNetworkError(err)) return 'Không kết nối được — kiểm tra mạng rồi thử lại.';
  // "Sign in again" only when /me confirmed it (the app now shows the sign-in screen), or
  // from the error screen, which never asks. Otherwise — /me failed, or said the session is
  // fine — there is nothing to sign in to: the generic "try later" below.
  if (err instanceof ApiError && err.status === 401 && (fromCrash || expired))
    return fromCrash
      ? 'Phiên đăng nhập đã hết — bấm Tải lại, đăng nhập rồi báo lại lỗi này.'
      : 'Phiên đăng nhập đã hết — đăng nhập lại để gửi. Nội dung vẫn được giữ.';
  // 504 = GitHub did not answer (slow, connection dropped): the report may be there already.
  if (err instanceof ApiError && err.status === 504)
    return 'Chưa rõ báo cáo đã tới chưa — có thể đã được gửi. Đợi vài phút rồi hãy gửi lại.';
  if (err instanceof ApiError && err.status === 429)
    return `Bạn đã gửi ${FEEDBACK_LIMIT} báo cáo trong ${FEEDBACK_WINDOW_MS / 3_600_000} giờ — thử lại sau.`;
  // 503 = the server has no GitHub token: a setup gap, retrying will not help.
  if (err instanceof ApiError && err.status === 503)
    return `Tính năng góp ý chưa được bật trên máy chủ.${kept}`;
  return `Chưa gửi được — thử lại sau ít phút.${kept}`;
}

/** The browser's own online flag. The error screen needs it: the sync store only follows
 *  online/offline once sync has started, which a crash on start never reaches. */
const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
const navigatorOnline = () => navigator.onLine;

/** A newer build is installed and waiting for this tab to reload. Answers "no" after a second
 *  rather than holding the send up when the service worker never answers. */
const WAITING_CHECK_MS = 1000;
async function isWaitingUpdate(): Promise<boolean> {
  const check =
    navigator.serviceWorker?.getRegistration().then((reg) => Boolean(reg?.waiting)) ??
    Promise.resolve(false);
  const timeout = new Promise<boolean>((done) => setTimeout(() => done(false), WAITING_CHECK_MS));
  return Promise.race([check, timeout]).catch(() => false);
}

/**
 * Issue #99 "Góp ý / Báo lỗi": type, description, optional technical details (ticked by
 * default, shown on request), sent to /api/feedback which opens a GitHub issue. The draft
 * is kept on the device until it is sent; offline the send button explains why it waits.
 */
export function FeedbackDialog({ onClose, onSent, crash }: Props) {
  const fromCrash = crash !== undefined;
  // The everyday draft is not mixed with a crash report (a different moment, other words).
  const [draft] = useState(() => (fromCrash ? null : readDraft()));
  const [type, setType] = useState<'bug' | 'idea'>(draft?.type ?? 'bug');
  const [description, setDescription] = useState(draft?.description ?? '');
  const [withTech, setWithTech] = useState(true);
  const [showTech, setShowTech] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const syncOnline = useSync((s) => s.online);
  const browserOnline = useSyncExternalStore(subscribeOnline, navigatorOnline);
  const online = fromCrash ? browserOnline : syncOnline;
  const indicator = useSync((s) => s.indicator);
  const [pendingUpdate, setPendingUpdate] = useState(false);
  useEffect(() => {
    void isWaitingUpdate().then(setPendingUpdate);
  }, []);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  const update = (next: { type?: 'bug' | 'idea'; description?: string }) => {
    const t = next.type ?? type;
    const d = next.description ?? description;
    if (next.type) setType(t);
    if (next.description !== undefined) {
      setDescription(d);
      setFieldError(null);
    }
    if (!fromCrash) writeDraft({ type: t, description: d });
  };

  // Re-read on every render: the sync store, the connection and the error list all re-render
  // this dialog, so the lines shown are the ones that would be sent.
  useSyncExternalStore(subscribeErrors, errorsLoggedCount);
  const techNow = (waiting: boolean, status: SyncIndicator, isOnline: boolean): FeedbackTech => {
    const t = techInfo(INDICATOR_TEXT[status], isOnline, waiting);
    // The crash is sent on its own; do not list it again among the recent errors.
    if (fromCrash) t.errors = t.errors.filter((e) => e !== crash);
    return t;
  };
  const tech = techNow(pendingUpdate, indicator, online);
  const techLines: [string, string][] = [
    ['Phiên bản', APP_VERSION],
    ['Bản build', tech.build ?? ''],
    ['Trình duyệt', tech.browser],
    ['Khung hiển thị', `${tech.screen}${tech.installed ? ', PWA đã cài' : ''}`],
    ['Màn hình thật', tech.display ?? ''],
    ['Đang mở', tech.route],
    ['Mạng', `${tech.online ? 'online' : 'offline'} · đồng bộ: ${tech.sync}`],
    ['Bản mới đang chờ', tech.pendingUpdate ? 'có' : 'không'],
    // The lines themselves, not just a count: an error message is the one field the app
    // does not write itself, so the user sees exactly what goes.
    ['Lỗi gần đây', [String(tech.errors.length), ...tech.errors].join('\n')],
  ];

  const send = async (retried = false): Promise<void> => {
    if (!fromCrash && description.trim() === '') {
      setFieldError('Viết vài chữ mô tả để gửi.');
      fieldRef.current?.focus();
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      // Read again at the moment of sending: the state may have changed since the dialog opened.
      const waiting = await isWaitingUpdate();
      setPendingUpdate(waiting);
      const live = useSync.getState();
      const sent = techNow(waiting, live.indicator, fromCrash ? navigatorOnline() : live.online);
      await api.sendFeedback({
        type: fromCrash ? 'bug' : type,
        description,
        version: APP_VERSION,
        ...(fromCrash ? { crash } : {}),
        ...(withTech ? { tech: sent } : {}),
      });
      if (!fromCrash) writeDraft(null);
      onSent();
    } catch (err) {
      // 401 goes to auth like every other one: an expired session shows the sign-in screen
      // (the draft is kept); a cookie another tab just rotated gets one more try. Not from
      // the error screen: the crashed app has no sign-in screen to show — the message says.
      let expired = false;
      if (err instanceof ApiError && err.status === 401 && !retried && !fromCrash) {
        // Only 'ok' (another tab just rotated the cookie) is worth sending again.
        const session = await useAuth.getState().checkSession();
        if (session === 'ok') return send(true);
        expired = session === 'expired';
        if (expired) useAuth.getState().expire();
      }
      setSendError(sendErrorText(err, fromCrash, expired));
      setSending(false);
    }
  };

  return (
    // While sending, closing would not stop the report — so it waits (Hủy, Esc, backdrop).
    <Dialog
      open
      onClose={sending ? () => {} : onClose}
      title={fromCrash ? 'Báo lỗi' : 'Góp ý / Báo lỗi'}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="space-y-4"
      >
        {fromCrash ? (
          <p className="rounded-btn border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            Lỗi vừa gặp đã được kèm vào báo cáo: {crash}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Loại">
            {TYPES.map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={type === key}
                onClick={() => update({ type: key })}
                className={`${pickerCls(type === key)} inline-flex min-h-11 items-center justify-center gap-1.5 px-3 text-sm`}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor={`${id}-text`} className="mb-1 block text-sm font-medium text-slate-700">
            {fromCrash ? 'Bạn đang làm gì lúc đó?' : 'Mô tả'}
            {fromCrash && <span className="font-normal text-slate-500"> (không bắt buộc)</span>}
          </label>
          <textarea
            ref={fieldRef}
            id={`${id}-text`}
            data-autofocus
            rows={4}
            maxLength={FEEDBACK_MAX_CHARS}
            value={description}
            onChange={(e) => update({ description: e.target.value })}
            placeholder={
              fromCrash
                ? 'Ví dụ: vừa kéo một hoạt động sang ngày khác'
                : 'Bạn đang làm gì, mong thấy gì, và app hiện ra gì?'
            }
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={`${id}-help`}
            className={`${INPUT_CLS} resize-y text-base ${fieldError ? 'border-red-500 ring-2 ring-red-100' : ''}`}
          />
          <p
            id={`${id}-help`}
            className={`mt-1 flex justify-between gap-2 text-xs ${fieldError ? 'text-red-600' : 'text-slate-500'}`}
          >
            <span>{fieldError ?? (fromCrash ? '' : 'Càng cụ thể càng dễ sửa.')}</span>
            <span className="text-slate-500">
              {description.length}/{FEEDBACK_MAX_CHARS}
            </span>
          </p>
        </div>

        <div className="rounded-btn border border-slate-200 px-3 py-2.5">
          <label className="flex cursor-pointer gap-2.5 text-sm text-slate-800">
            <input
              type="checkbox"
              className="mt-1 accent-brand-700"
              checked={withTech}
              onChange={(e) => setWithTech(e.target.checked)}
            />
            <span>
              Kèm thông tin kỹ thuật
              <span className="block text-xs text-slate-500">
                Phiên bản, trình duyệt, màn đang mở và lỗi gần đây — không đọc dữ liệu chuyến đi.
              </span>
            </span>
          </label>
          <button
            type="button"
            aria-expanded={showTech}
            aria-controls={`${id}-tech`}
            onClick={() => setShowTech((v) => !v)}
            className="mt-1 ml-6 inline-flex min-h-8 items-center gap-1 rounded-chip max-lg:min-h-11 text-sm font-medium text-brand-700 outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            {showTech ? 'Ẩn' : 'Xem sẽ gửi gì'}
            {showTech ? (
              <ChevronUp size={14} aria-hidden="true" />
            ) : (
              <ChevronDown size={14} aria-hidden="true" />
            )}
          </button>
          {showTech && (
            <dl
              id={`${id}-tech`}
              className="mt-2 ml-6 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-btn bg-slate-50 p-2 font-mono text-xs break-all text-slate-700"
            >
              {(withTech ? techLines : techLines.slice(0, 1)).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="whitespace-pre-line">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {!online && (
          <p className="flex items-center gap-2 rounded-btn border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <WifiOff size={14} aria-hidden="true" className="shrink-0" />
            {fromCrash ? 'Cần mạng để gửi.' : 'Cần mạng để gửi. Nội dung vẫn giữ khi bạn mở lại.'}
          </p>
        )}
        {sendError && (
          <p role="alert" className="text-sm text-red-600">
            {sendError}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className={`${btnSecondary} flex-1`}
          >
            Hủy
          </button>
          <button type="submit" disabled={!online || sending} className={`${btnPrimary} flex-1`}>
            <Send size={16} aria-hidden="true" />
            {sending ? 'Đang gửi…' : 'Gửi'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
