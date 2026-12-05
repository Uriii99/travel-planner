import { LoaderCircle } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { isChunkError, isRecovering, markBootOk, RELOAD_FLAG, STABLE_MS } from '../lib/chunkReload';
import { reloadPage } from '../lib/reload';

type State = { error: unknown };

/**
 * Last line of defence (fix #23): a render error — typically a lazy chunk that could not
 * be loaded — must never leave a blank page. While the one-time recovery reload is on its
 * way it says so; otherwise it explains what to do, with a manual reload button.
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };
  private timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(error: unknown): State {
    return { error };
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
      </div>
    );
  }
}
