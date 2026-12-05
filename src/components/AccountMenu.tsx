import { LogOut, MonitorSmartphone, Trash2, UserX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../lib/version';
import { Z } from '../lib/z';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { showToast } from '../store/toast';
import { DeleteAccountDialog } from './DeleteAccountDialog';

/**
 * Circular account button for the page header: first letter of the username, opening a
 * small popover with the full username and the logout actions.
 */
export function AccountMenu() {
  const username = useAuth((s) => s.user?.username);
  const logout = useAuth((s) => s.logout);
  const logoutOthers = useAuth((s) => s.logoutOthers);
  // Offline: the server cannot be told — the action needs it (S1). The live network state
  // (online/offline events, as SyncStatus) — not auth's `unreachable`, which is only set at
  // start-up and never cleared when the signal returns (review PR #29).
  const offline = !useSync((s) => s.online);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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

  /**
   * S1 — lost phone / forgot to sign out somewhere: every OTHER device of this account is
   * signed out at its next sync; this one stays in. Nothing local is touched anywhere.
   */
  const signOutOthers = async () => {
    const ok = window.confirm(
      'Thoát tài khoản trên mọi thiết bị khác?\n\n' +
        'Các máy đó phải đăng nhập lại ở lần đồng bộ tới (máy đang mất mạng: khi có mạng lại). ' +
        'Dữ liệu chưa đồng bộ trên các máy đó không mất — đăng nhập lại là gửi lên. ' +
        'Máy này vẫn giữ đăng nhập.',
    );
    if (!ok) return;
    setOpen(false);
    const err = await logoutOthers();
    showToast(err ?? 'Đã thoát trên các thiết bị khác.');
  };

  const wipeAndLogout = () => {
    // Shared-machine wipe (review 2.9): unpushed work would be destroyed, so warn first.
    const dirtyCount = Object.values(useSync.getState().meta).filter(
      (m) => m.dirty || m.pendingDelete,
    ).length;
    const warning =
      dirtyCount > 0
        ? `Còn ${dirtyCount} kế hoạch chưa đồng bộ — xóa là MẤT LUÔN các thay đổi đó trên máy này.\n\nXóa dữ liệu trên máy này và thoát?`
        : 'Xóa toàn bộ dữ liệu kế hoạch lưu trên máy này rồi thoát?\n(Dữ liệu trên server không bị ảnh hưởng — đăng nhập lại sẽ tải về.)';
    if (window.confirm(warning)) void logout(true);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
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
        <div
          className="absolute right-0 top-12 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
          style={{ zIndex: Z.accountMenu }}
        >
          <div role="menu" aria-label="Tài khoản">
            <p className="truncate px-3 py-2 text-sm font-medium text-slate-700" title={username}>
              {username}
            </p>
            <button
              type="button"
              role="menuitem"
              ref={firstItemRef}
              onClick={() => void logout()}
              // Plain sign-out is the safe, everyday action: neutral. Red is kept for the one
              // item that destroys data on this device (review v0.7.3).
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut size={16} aria-hidden="true" />
              Thoát
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => void signOutOthers()}
              disabled={offline}
              className="flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <MonitorSmartphone size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                Thoát trên các thiết bị khác
                <span className="block text-xs text-slate-500">
                  {offline ? 'Cần mạng để làm việc này' : 'khi mất máy hoặc quên thoát'}
                </span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={wipeAndLogout}
              className="flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
            >
              <Trash2 size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                Thoát và xóa dữ liệu trên máy này
                <span className="block text-xs text-red-600">dùng cho máy dùng chung</span>
              </span>
            </button>
            {/* Issue #45 — the one action that also deletes the SERVER data: set apart by a
                rule (skill destructive-nav-separation), confirmed in its own dialog. */}
            <div className="my-1 border-t border-slate-100" role="separator" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setDeleting(true);
              }}
              className="flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-red-700 hover:bg-red-50"
            >
              <UserX size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                Xóa tài khoản…
                <span className="block text-xs text-red-600">xóa vĩnh viễn trên máy chủ</span>
              </span>
            </button>
          </div>
          {/* Outside role="menu" (review PR #27): a menu owns menuitems only — plain text
              in it is flagged by a11y checkers and read as part of the menu. */}
          <p className="mt-1 border-t border-slate-100 px-3 pt-2 pb-1 text-caption text-slate-500">
            Phiên bản {APP_VERSION}
          </p>
        </div>
      )}
      {deleting && (
        <DeleteAccountDialog
          onClose={() => {
            setDeleting(false);
            // The menu item that opened it is gone: hand focus back to the account button
            // instead of dropping keyboard users at the top of the page.
            triggerRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
