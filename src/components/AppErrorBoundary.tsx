import { LoaderCircle, MessageSquareWarning } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { isChunkError, isRecovering, markBootOk, RELOAD_FLAG, STABLE_MS } from '../lib/chunkReload';
import { errorLine, logError } from '../lib/feedback';
import { reloadPage } from '../lib/reload';
import { useAuth } from '../store/auth';
import { FeedbackDialog } from './FeedbackDialog';

type State = { error: unknown; reporting: boolean; reported: boolean };

/**
 * Last line of defence (fix #23): a render error — typically a lazy chunk that could not
 * be loaded — must never leave a blank page. While the one-time recovery reload is on its
 * way it says so; otherwise it explains what to do, with a manual reload button — and,
 * for a signed-in user, "Báo lỗi này" (issue #99) with the error attached.
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, reporting: false, reported: false };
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
    const { error, reporting, reported } = this.state;
    if (error === null) return this.props.children;
    if (isChunkError(error) && isRecovering()) {
      return (
        <p className="flex min-h-screen items-center justify-center gap-2 bg-paper text-slate-500">
          <LoaderCircle size={18} className="animate-spin" /> Đang tải lại bản mới…
        </p>
      );
    }
    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center"
      >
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
        {/* Sending needs a session; the Toaster lives inside the crashed tree, so the
            thanks is said here instead. */}
        {reported ? (
          <p role="status" className="text-sm text-slate-600">
            Đã gửi báo cáo, cảm ơn bạn!
          </p>
        ) : (
          useAuth.getState().status === 'authed' && (
            <button
              type="button"
              onClick={() => this.setState({ reporting: true })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-btn border border-slate-200 bg-white px-5 font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageSquareWarning size={16} aria-hidden="true" />
              Báo lỗi này
            </button>
          )
        )}
        {reporting && (
          <FeedbackDialog
            crash={errorLine(error)}
            onClose={() => this.setState({ reporting: false })}
            onSent={() => this.setState({ reporting: false, reported: true })}
          />
        )}
      </div>
    );
  }
}
