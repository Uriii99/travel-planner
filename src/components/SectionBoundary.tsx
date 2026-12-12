import { LoaderCircle } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { isChunkError, isRecovering } from '../lib/chunkReload';
import { logError } from '../lib/feedback';
import { reloadPage } from '../lib/reload';

type State = { error: unknown };

/**
 * Error boundary for one optional part of a screen (the lazy maps — review PR #23): if its
 * chunk cannot be loaded, only that box says so and the itinerary around it keeps working,
 * instead of AppErrorBoundary replacing the whole app. The one-time recovery reload
 * (vite:preloadError → chunkReload) still runs; while it does, the box says "Đang tải lại…".
 */
export class SectionBoundary extends Component<{ label: string; children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  // A caught error never reaches window 'error': list it for "Lỗi gần đây" (issue #99).
  componentDidCatch(error: unknown) {
    logError(error);
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    const recovering = isChunkError(error) && isRecovering();
    return (
      <div
        role="status"
        className="flex h-full min-h-40 flex-col items-center justify-center gap-2 bg-slate-100 p-4 text-center text-sm text-slate-600"
      >
        {recovering ? (
          <span className="flex items-center gap-2">
            <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> Đang tải lại…
          </span>
        ) : (
          <>
            <span>Không tải được {this.props.label}.</span>
            {/* React.lazy keeps the rejected import, so clearing the error would only
                fail again — a real retry needs a page load. */}
            <button
              type="button"
              onClick={reloadPage}
              className="min-h-11 rounded-btn border border-field bg-white px-4 font-medium text-slate-700"
            >
              Tải lại
            </button>
          </>
        )}
      </div>
    );
  }
}
