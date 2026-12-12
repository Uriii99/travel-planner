import { LoaderCircle, MessageSquareWarning } from 'lucide-react';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { isChunkError, isRecovering, markBootOk, RELOAD_FLAG, STABLE_MS } from '../lib/chunkReload';
import { errorLine, logError } from '../lib/feedback';
import { reloadPage } from '../lib/reload';
import { useAuth } from '../store/auth';
import { FeedbackDialog } from './FeedbackDialog';

type State = { error: unknown };

/**
 * "Báo lỗi này" on the error screen (issue #99). A function component so it follows the
 * auth store: a crash while /auth/me is still pending shows the button once it resolves.
 * Sending needs a session; the Toaster lives inside the crashed tree, so the thanks is
 * said here instead.
 */
function CrashReport({ error }: { error: unknown }) {
  const authed = useAuth((s) => s.status === 'authed');
  // A crash on the very first render means App's effect never ran check(): ask here, once,
  // or the status stays 'unknown' and the button never shows.
  useEffect(() => {
    if (useAuth.getState().status === 'unknown') void useAuth.getState().check();
  }, []);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  if (reported)
    return (
      // The button that opened the dialog is gone: focus lands here, not on <body>.
      <p
        role="status"
        tabIndex={-1}
        ref={(el) => el?.focus()}
        className="text-sm text-slate-600 outline-none"
      >
        Đã gửi báo cáo, cảm ơn bạn!
      </p>
    );
  // Once open, the dialog stays even if the session drops meanwhile: the words typed are
  // not taken away without a word (it says why itself).
  if (!authed && !reporting) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setReporting(true)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-btn border border-slate-200 bg-white px-5 font-medium text-slate-700 hover:bg-slate-50"
      >
        <MessageSquareWarning size={16} aria-hidden="true" />
        Báo lỗi này
      </button>
      {reporting && (
        <FeedbackDialog
          crash={errorLine(error)}
          onClose={() => setReporting(false)}
          onSent={() => {
            setReporting(false);
            setReported(true);
          }}
        />
      )}
    </>
  );
}

/** Nothing above the error screen catches its errors: if the report part itself throws,
 *  only that part goes — "Tải lại" stays, the page never turns blank (fix #23). */
class ReportGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? (
      <p className="text-sm text-slate-500">Chưa mở được phần báo lỗi — hãy thử tải lại.</p>
    ) : (
      this.props.children
    );
  }
}

/**
 * Last line of defence (fix #23): a render error — typically a lazy chunk that could not
 * be loaded — must never leave a blank page. While the one-time recovery reload is on its
 * way it says so; otherwise it explains what to do, with a manual reload button — and,
 * for a signed-in user, "Báo lỗi này" (issue #99) with the error attached.
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };
  private timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  componentDidCatch(error: unknown) {
    logError(error);
  }

  componentDidMount() {
    this.timer = setTimeout(() => {
      if (this.state.error === null) markBootOk();
    }, STABLE_MS);
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (isChunkError(error) && isRecovering()) {
      return (
        <p className="flex min-h-screen items-center justify-center gap-2 bg-paper text-slate-500">
          <LoaderCircle size={18} className="animate-spin" /> Đang tải lại bản mới…
        </p>
      );
    }
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
        {/* Only the message is the alert: the report form below is not read out as one. */}
        <div role="alert" className="flex flex-col items-center gap-4">
          <p className="font-medium text-slate-700">
            {isChunkError(error)
              ? 'Tải không được — thử đóng và mở lại app.'
              : 'Có lỗi khi hiển thị — thử tải lại.'}
          </p>
          <p className="text-sm text-slate-500">Dữ liệu trên máy này vẫn an toàn.</p>
          <button
            type="button"
            onClick={() => {
              // A deliberate tap: allow one automatic recovery again afterwards.
              try {
                sessionStorage.removeItem(RELOAD_FLAG);
              } catch {
                /* private mode */
              }
              reloadPage();
            }}
            className="min-h-11 rounded-btn bg-brand-400 px-5 font-medium text-brand-900 hover:bg-brand-500"
          >
            Tải lại
          </button>
        </div>
        <ReportGuard>
          <CrashReport error={error} />
        </ReportGuard>
      </div>
    );
  }
}
