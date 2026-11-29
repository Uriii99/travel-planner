import { X } from 'lucide-react';
import { Z } from '../lib/z';
import { dismissToast, useToast } from '../store/toast';

/**
 * The single toast slot. Sits above the bottom nav + FAB on phones, bottom-centre on
 * desktop; `role="status"` so screen readers announce it.
 */
export function Toaster() {
  const toast = useToast((s) => s.toast);
  if (!toast) return null;
  return (
    <div
      role="status"
      style={{ zIndex: Z.toast }}
      className="fixed inset-x-3 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] mx-auto flex max-w-md items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg lg:bottom-6"
    >
      <span className="min-w-0 flex-1">{toast.message}</span>
      {toast.undo && (
        <button
          type="button"
          onClick={() => {
            toast.undo?.();
            dismissToast(toast.id);
          }}
          className="shrink-0 rounded-lg px-2 py-1 font-semibold text-brand-200 hover:bg-white/10"
        >
          Hoàn tác
        </button>
      )}
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => dismissToast(toast.id)}
        className="shrink-0 rounded-lg p-1 text-slate-300 hover:bg-white/10"
      >
        <X size={16} />
      </button>
    </div>
  );
}
