import { LogOut, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../lib/version';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';

/**
 * Circular account button for the page header: first letter of the username, opening a
 * small popover with the full username and the logout actions.
 */
export function AccountMenu() {
  const username = useAuth((s) => s.user?.username);
  const logout = useAuth((s) => s.logout);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // Move focus into the menu so keyboard users land on the first action (review, a11y).
    firstItemRef.current?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End')
        return;
      const items = Array.from(
        rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
      );
      if (items.length === 0) return;
      e.preventDefault();
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? items.length - 1
            : e.key === 'ArrowDown'
              ? (index + 1) % items.length
              : (index - 1 + items.length) % items.length;
      items[next]?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!username) return null;

  const wipeAndLogout = () => {
    // Shared-machine wipe (review 2.9): unpushed work would be destroyed, so warn first.
    const dirtyCount = Object.values(useSync.getState().meta).filter(
      (m) => m.dirty || m.pendingDelete,
    ).length;
    const warning =
      dirtyCount > 0
        ? `Còn ${dirtyCount} chuyến đi chưa đồng bộ — xóa là MẤT LUÔN các thay đổi đó trên máy này.\n\nXóa dữ liệu trên máy này và thoát?`
        : 'Xóa toàn bộ dữ liệu chuyến đi lưu trên máy này rồi thoát?\n(Dữ liệu trên server không bị ảnh hưởng — đăng nhập lại sẽ tải về.)';
    if (window.confirm(warning)) void logout(true);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Tài khoản ${username}`}
        title={`Tài khoản ${username}`}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 font-semibold text-white shadow-sm hover:bg-brand-700"
      >
        {username.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-[1200] w-64 rounded-xl border bg-white p-2 shadow-lg">
          <div role="menu" aria-label="Tài khoản">
            <p className="truncate px-3 py-2 text-sm font-medium text-slate-700" title={username}>
              {username}
            </p>
            <button
              type="button"
              role="menuitem"
              ref={firstItemRef}
              onClick={() => void logout()}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
            >
              <LogOut size={16} />
              Thoát
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={wipeAndLogout}
              className="flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-500 hover:bg-slate-50"
            >
              <Trash2 size={16} className="mt-0.5 shrink-0" />
              <span>
                Thoát và xóa dữ liệu trên máy này
                <span className="block text-xs text-slate-400">dùng cho máy dùng chung</span>
              </span>
            </button>
          </div>
          {/* Outside role="menu" (review PR #27): a menu owns menuitems only — plain text
              in it is flagged by a11y checkers and read as part of the menu. */}
          <p className="mt-1 border-t border-slate-100 px-3 pt-2 pb-1 text-[11px] text-slate-400">
            Phiên bản {APP_VERSION}
          </p>
        </div>
      )}
    </div>
  );
}
