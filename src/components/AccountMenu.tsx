import { LogOut, MonitorSmartphone, Trash2, UserX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../lib/version';
import { Z } from '../lib/z';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { showToast } from '../store/toast';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { ConfirmDialog } from './Dialog';
import { MENU_ITEM_CLS, MENU_ITEM_TONE } from './ui';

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
  // F20: the three sign-out actions confirm in the app's own ConfirmDialog instead of
  // window.confirm — same look as every other destructive/important choice in the app.
  const [confirm, setConfirm] = useState<'logout' | 'wipe' | 'others' | null>(null);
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

  // Issue 5 (review UI-2): subscribed, not a getState() snapshot — the wipe warning must
  // update if a sync finishes (or new work dirties a trip) while the dialog is open.
  const wipeDirtyCount = useSync(
    (s) => Object.values(s.meta).filter((m) => m.dirty || m.pendingDelete).length,
  );

  if (!username) return null;

  /**
   * Hand focus back to the account button once the dialog is gone. Deferred: a native
   * <dialog> returns focus to whoever opened it SYNCHRONOUSLY inside close() — the menu
   * item is detached by then, so focus would land on <body> and override anything we set
   * before the close. After the timeout ours is the last word (found via keyboard test).
   */
  const focusTriggerSoon = () => setTimeout(() => triggerRef.current?.focus(), 0);

  const closeConfirm = () => {
    setConfirm(null);
    focusTriggerSoon();
  };

  /**
   * S1 — lost phone / forgot to sign out somewhere: every OTHER device of this account is
   * signed out at its next sync; this one stays in. Nothing local is touched anywhere.
   */
  const signOutOthers = async () => {
    // The menu item is disabled while offline, but the network can drop AFTER the confirm
    // dialog opened (review UI-2) — re-check at the moment of truth instead of trusting it.
    if (!useSync.getState().online) {
      showToast('Cần mạng để thoát trên các máy khác.');
      return;
    }
    const err = await logoutOthers();
    showToast(err ?? 'Đã thoát trên các thiết bị khác.');
  };

  // Shared-machine wipe (review 2.9): unpushed work would be destroyed, so the confirm text
  // warns about the unsynced count — read live from the store via the useSync selector
  // above, updating even while the confirm dialog is open (review UI-2, issue 5).
  const wipeMessage =
    wipeDirtyCount > 0 ? (
      <>
        <p className="font-medium text-red-700">
          Còn {wipeDirtyCount} kế hoạch chưa đồng bộ — xóa là MẤT LUÔN các thay đổi đó trên máy này.
        </p>
        <p className="mt-2">Xóa dữ liệu trên máy này và thoát?</p>
      </>
    ) : (
      <>
        <p>Xóa toàn bộ dữ liệu kế hoạch lưu trên máy này rồi thoát?</p>
        <p className="mt-2 text-slate-500">
          Dữ liệu trên server không bị ảnh hưởng — đăng nhập lại sẽ tải về.
        </p>
      </>
    );

  const confirmProps = {
    logout: {
      title: 'Thoát tài khoản',
      message: (
        <>
          <p>Thoát khỏi tài khoản trên máy này?</p>
          <p className="mt-2 text-slate-500">
            Dữ liệu trên máy vẫn giữ nguyên — đăng nhập lại là dùng tiếp.
          </p>
        </>
      ),
      confirmLabel: 'Thoát',
      tone: 'primary' as const,
      onConfirm: () => void logout(),
    },
    wipe: {
      title: 'Thoát và xóa dữ liệu',
      message: wipeMessage,
      confirmLabel: 'Xóa và thoát',
      tone: 'danger' as const,
      onConfirm: () => void logout(true),
    },
    others: {
      title: 'Thoát trên các thiết bị khác',
      message: (
        <>
          <p>Thoát tài khoản trên mọi thiết bị khác?</p>
          <p className="mt-2">
            Các máy đó phải đăng nhập lại ở lần đồng bộ tới (máy đang mất mạng: khi có mạng lại). Dữ
            liệu chưa đồng bộ trên các máy đó không mất — đăng nhập lại là gửi lên.
          </p>
          <p className="mt-2 text-slate-500">Máy này vẫn giữ đăng nhập.</p>
        </>
      ),
      confirmLabel: 'Thoát trên các máy khác',
      tone: 'primary' as const,
      onConfirm: () => void signOutOthers(),
    },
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
          className="absolute right-0 top-12 w-72 rounded-card border border-slate-200 bg-white p-2 shadow-lg"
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
              onClick={() => {
                setOpen(false);
                setConfirm('logout');
              }}
              // Plain sign-out is the safe, everyday action: neutral. Red is kept for the one
              // item that destroys data on this device (review v0.7.3).
              className={`${MENU_ITEM_CLS} ${MENU_ITEM_TONE.default} items-center font-medium text-slate-700`}
            >
              <LogOut size={16} aria-hidden="true" />
              Thoát
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setConfirm('others');
              }}
              disabled={offline}
              className={`${MENU_ITEM_CLS} ${MENU_ITEM_TONE.default} items-start text-slate-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent`}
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
              onClick={() => {
                setOpen(false);
                setConfirm('wipe');
              }}
              className={`${MENU_ITEM_CLS} ${MENU_ITEM_TONE.danger} items-start text-red-600`}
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
              className={`${MENU_ITEM_CLS} ${MENU_ITEM_TONE.danger} items-start text-red-700`}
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
      {confirm && (
        <ConfirmDialog
          open
          title={confirmProps[confirm].title}
          message={confirmProps[confirm].message}
          confirmLabel={confirmProps[confirm].confirmLabel}
          tone={confirmProps[confirm].tone}
          onConfirm={confirmProps[confirm].onConfirm}
          onClose={closeConfirm}
        />
      )}
      {deleting && (
        <DeleteAccountDialog
          onClose={() => {
            setDeleting(false);
            focusTriggerSoon();
          }}
        />
      )}
    </div>
  );
}
