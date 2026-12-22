import {
  KeyRound,
  LogOut,
  MessageSquareWarning,
  MonitorSmartphone,
  Smartphone,
  Trash2,
  UserX,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { isStandalone } from '../lib/standalone';
import { APP_VERSION } from '../lib/version';
import { Z } from '../lib/z';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { showToast } from '../store/toast';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { FeedbackDialog } from './FeedbackDialog';
import { InstallGuideDialog } from './InstallGuideDialog';
import { ConfirmDialog } from './Dialog';
import { menuItemCls } from './ui';
import { useMenuKeyboard } from '../lib/useMenuKeyboard';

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
  const [installing, setInstalling] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  // F20: the three sign-out actions confirm in the app's own ConfirmDialog instead of
  // window.confirm — same look as every other destructive/important choice in the app.
  const [confirm, setConfirm] = useState<'logout' | 'wipe' | 'others' | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const onClose = useCallback(() => setOpen(false), []);
  // Same as the ⋯ menus: park focus on the trigger BEFORE the item unmounts, so the
  // ConfirmDialog opened next returns focus to the account button, not <body>.
  const pick = () => {
    triggerRef.current?.focus({ preventScroll: true });
    setOpen(false);
  };

  useMenuKeyboard({ open, onClose, rootRef, triggerRef });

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
        className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-400 font-semibold text-brand-900 shadow-sm hover:bg-brand-500"
      >
        {username.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div
          className="absolute right-0 top-12 max-h-[calc(100dvh-4rem)] w-72 overflow-y-auto rounded-card border border-slate-200 bg-white p-2 shadow-lg"
          style={{ zIndex: Z.accountMenu }}
        >
          <div role="menu" aria-label="Tài khoản">
            <p className="truncate px-3 py-2 text-sm font-medium text-slate-700" title={username}>
              {username}
            </p>
            {/* Issue #99: always reachable from any screen with the avatar; ruled off from
                the sign-out group below. Offline the dialog itself says why it waits. */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                pick();
                setReporting(true);
              }}
              className={`${menuItemCls('default')} items-center font-medium text-slate-700`}
            >
              <MessageSquareWarning size={16} aria-hidden="true" />
              Góp ý / Báo lỗi
            </button>
            {/* Issue #109: an everyday account action — neutral, beside "Góp ý", away from
                the sign-out / delete group. Needs the server, so off while offline. */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                pick();
                setChangingPassword(true);
              }}
              disabled={offline}
              className={`${menuItemCls('default')} items-start text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent`}
            >
              <KeyRound size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span className="font-medium">
                Đổi mật khẩu
                <span className="block text-xs font-normal text-slate-500">
                  {offline ? 'Cần mạng để làm việc này' : 'các thiết bị khác sẽ phải đăng nhập lại'}
                </span>
              </span>
            </button>
            <div className="my-1 border-t border-slate-100" role="separator" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                pick();
                setConfirm('logout');
              }}
              // Plain sign-out is the safe, everyday action: neutral. Red is kept for the one
              // item that destroys data on this device (review v0.7.3).
              className={`${menuItemCls('default')} items-center font-medium text-slate-700`}
            >
              <LogOut size={16} aria-hidden="true" />
              Thoát
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                pick();
                setConfirm('others');
              }}
              disabled={offline}
              className={`${menuItemCls('default')} items-start text-slate-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent`}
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
                pick();
                setConfirm('wipe');
              }}
              className={`${menuItemCls('danger')} items-start text-red-600`}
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
                pick();
                setDeleting(true);
              }}
              className={`${menuItemCls('danger')} items-start text-red-700`}
            >
              <UserX size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                Xóa tài khoản…
                <span className="block text-xs text-red-600">xóa vĩnh viễn trên máy chủ</span>
              </span>
            </button>
            {/* Already opened from the home-screen icon: the steps cannot apply (review
                PR #82). Otherwise ruled off from "Xóa tài khoản…" above, so a slightly-off
                tap on this everyday item never lands on the irreversible one. */}
            {!isStandalone() && (
              <>
                <div className="my-1 border-t border-slate-100" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    pick();
                    setInstalling(true);
                  }}
                  className={`${menuItemCls('default')} items-center font-medium text-slate-700`}
                >
                  <Smartphone size={16} aria-hidden="true" />
                  Cài lên màn hình chính
                </button>
              </>
            )}
          </div>
          {/* Outside role="menu" (review PR #27): a menu owns menuitems only — plain text
              in it is flagged by a11y checkers and read as part of the menu. */}
          <p className="mt-1 border-t border-slate-100 px-3 pt-2 pb-1 text-caption text-slate-500">
            Phiên bản {APP_VERSION}
          </p>
        </div>
      )}
      {installing && <InstallGuideDialog open onClose={() => setInstalling(false)} />}
      {reporting && (
        <FeedbackDialog
          onClose={() => {
            setReporting(false);
            focusTriggerSoon();
          }}
          onSent={() => {
            setReporting(false);
            focusTriggerSoon();
            showToast('Đã gửi, cảm ơn bạn!');
          }}
        />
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
      {changingPassword && (
        <ChangePasswordDialog
          onClose={() => {
            setChangingPassword(false);
            focusTriggerSoon();
          }}
          onDone={() => {
            setChangingPassword(false);
            focusTriggerSoon();
            showToast('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.');
          }}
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
