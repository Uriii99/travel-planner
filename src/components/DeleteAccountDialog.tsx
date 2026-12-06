import { TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { Dialog, labelCls } from './Dialog';
import { btnDanger, btnSecondary, INPUT_CLS } from './ui';

/**
 * Issue #45: delete the signed-in account for good. Irreversible, so it asks for the exact
 * username (typed — a deliberate act, not a reflex tap) and the current password, says
 * exactly what goes, and warns when this device still holds unsynced changes. On success
 * the store wipes this device's data and reloads onto the login screen.
 */
export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const username = useAuth((s) => s.user?.username) ?? '';
  const deleteAccount = useAuth((s) => s.deleteAccount);
  const online = useSync((s) => s.online);
  const unsynced = useSync(
    (s) => Object.values(s.meta).filter((m) => m.dirty || m.pendingDelete).length,
  );
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    // Exactly as created — usernames are case-sensitive (issue #34).
    if (typed.trim() !== username) {
      setNameError(`Gõ đúng tên đăng nhập “${username}” để xác nhận.`);
      document.getElementById('del-username')?.focus();
      return;
    }
    if (!password) {
      // Next to its field (skill error-placement), like the username error.
      setPasswordError('Nhập mật khẩu hiện tại.');
      document.getElementById('del-password')?.focus();
      return;
    }
    setBusy(true);
    const err = await deleteAccount(username, password);
    setBusy(false);
    if (err) {
      setError(err);
      setPassword('');
    }
  };

  return (
    <Dialog open onClose={onClose} title="Xóa tài khoản">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="flex gap-2 rounded-chip bg-red-50 px-3 py-2.5 text-sm text-red-800">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            Xóa <b>vĩnh viễn</b> tài khoản <b>{username}</b> cùng toàn bộ kế hoạch, lịch trình, chi
            tiêu, đặt chỗ và mẫu chuẩn bị — trên máy chủ và trên máy này.{' '}
            <b>Không khôi phục được.</b>
          </p>
        </div>
        {unsynced > 0 && (
          <p className="text-sm text-amber-800">
            Máy này còn {unsynced} kế hoạch chưa đồng bộ — các thay đổi đó cũng mất. Nếu cần giữ,
            xuất file JSON trước (menu ⋯ của từng kế hoạch).
          </p>
        )}
        <div>
          <label htmlFor="del-username" className={labelCls}>
            Gõ tên đăng nhập <b>{username}</b> để xác nhận
          </label>
          <input
            id="del-username"
            data-autofocus
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              setNameError(null);
            }}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'del-username-error' : undefined}
            className={`${INPUT_CLS} ${nameError ? 'border-red-400!' : ''}`}
          />
          {nameError && (
            <p id="del-username-error" className="mt-1 text-xs font-medium text-red-600">
              {nameError}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="del-password" className={labelCls}>
            Mật khẩu hiện tại
          </label>
          <input
            id="del-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setPasswordError(null);
            }}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={passwordError ? 'del-password-error' : undefined}
            className={`${INPUT_CLS} ${passwordError ? 'border-red-400!' : ''}`}
          />
          {passwordError && (
            <p id="del-password-error" className="mt-1 text-xs font-medium text-red-600">
              {passwordError}
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="rounded-chip bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {!online && (
          <p className="text-sm text-slate-600">Cần mạng để xóa tài khoản trên máy chủ.</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Hủy
          </button>
          <button
            type="submit"
            disabled={busy || !online}
            aria-busy={busy || undefined}
            className={btnDanger}
          >
            {busy ? 'Đang xóa…' : 'Xóa tài khoản vĩnh viễn'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
