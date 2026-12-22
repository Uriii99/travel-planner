import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PASSWORD_MIN, passwordCounter, passwordError } from '../lib/authValidation';
import { PASSWORD_UNCLEAR, useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { Dialog, labelCls } from './Dialog';
import { btnPrimary, btnSecondary, INPUT_CLS } from './ui';

type Field = 'current' | 'new';

/**
 * Issue #109 "Đổi mật khẩu": the current password and a new one (≥ 12, like sign-up — a
 * show/hide button instead of a "type it again" field, as on the login screen). Every other
 * device is signed out; this one stays signed in. Errors sit under their own field.
 */
export function ChangePasswordDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const username = useAuth((s) => s.user?.username) ?? '';
  const changePassword = useAuth((s) => s.changePassword);
  const online = useSync((s) => s.online);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [fieldError, setFieldError] = useState<{ field: Field; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // "Không rõ đã đổi chưa" holds any sign-out while it is on screen; it happens once this
  // closes. Held only by a dialog still open when the answer came — one signed out
  // meanwhile is gone and could never release it (review PR #115).
  const open = useRef(true);
  const held = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      if (held.current) useAuth.getState().releaseExpiry();
      held.current = false;
    };
  }, []);
  // Not closable while the change is on its way: its answer (an error, or "không rõ") has
  // nowhere else to go (review PR #115). A second Esc closes the native <dialog> without a
  // cancel event — it is shown again, never left closed while React still holds it open.
  const close = () => {
    if (!busy) return onClose();
    const dialog = document.getElementById('cp-current')?.closest('dialog');
    if (dialog && !dialog.open) dialog.showModal();
  };
  // An earlier try said "không rõ": a 401 now may be that very change having ended this
  // session — keep the advice on which password to try, not "đăng nhập lại rồi thử lại".
  const wasUnclear = useRef(false);

  const fail = (field: Field, message: string) => {
    setFieldError({ field, message });
    document.getElementById(field === 'current' ? 'cp-current' : 'cp-new')?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!current) return fail('current', 'Nhập mật khẩu hiện tại.');
    const rule = passwordError(next, 'register');
    if (rule) return fail('new', rule);
    if (next === current) return fail('new', 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    setBusy(true);
    const err = await changePassword(current, next);
    setBusy(false);
    if (!err) return onDone();
    if (err.unclear && open.current && !held.current) {
      held.current = true;
      useAuth.getState().holdExpiry();
    }
    if (err.unclear) wasUnclear.current = true;
    if (err.field === 'current') setCurrent('');
    if (err.field) fail(err.field, err.message);
    else setError(err.expired && wasUnclear.current ? PASSWORD_UNCLEAR : err.message);
  };

  const count = passwordCounter(next);
  return (
    <Dialog open onClose={close} title="Đổi mật khẩu">
      <form onSubmit={submit} noValidate className="space-y-4">
        {/* For password managers (iOS Keychain…): which account's saved password to update. */}
        <input type="text" hidden readOnly autoComplete="username" value={username} />
        <PasswordInput
          id="cp-current"
          label="Mật khẩu hiện tại"
          autoComplete="current-password"
          value={current}
          onChange={(v) => {
            setCurrent(v);
            if (fieldError?.field === 'current') setFieldError(null);
          }}
          error={fieldError?.field === 'current' ? fieldError.message : undefined}
          autoFocus
        />
        <PasswordInput
          id="cp-new"
          label="Mật khẩu mới"
          autoComplete="new-password"
          value={next}
          onChange={(v) => {
            setNext(v);
            if (fieldError?.field === 'new') setFieldError(null);
          }}
          error={fieldError?.field === 'new' ? fieldError.message : undefined}
          counter={count}
          rule={`Tối thiểu ${PASSWORD_MIN} ký tự — một cụm từ dài dễ nhớ là tốt nhất.`}
        />
        <p className="text-sm text-slate-600">
          Sau khi đổi, các thiết bị khác sẽ phải đăng nhập lại. Máy này vẫn giữ đăng nhập.
        </p>
        {error && (
          <p role="alert" className="rounded-chip bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {!online && <p className="text-sm text-slate-600">Cần mạng để đổi mật khẩu.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} disabled={busy} className={btnSecondary}>
            Hủy
          </button>
          <button
            type="submit"
            disabled={busy || !online}
            aria-busy={busy || undefined}
            className={btnPrimary}
          >
            {busy ? 'Đang đổi…' : 'Đổi mật khẩu'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function PasswordInput({
  id,
  label,
  autoComplete,
  value,
  onChange,
  error,
  counter,
  rule,
  autoFocus,
}: {
  id: string;
  label: string;
  autoComplete: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  counter?: { text: string; ok: boolean };
  rule?: string;
  autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  const hint = error ? `${id}-error` : rule ? `${id}-rule` : undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className={labelCls}>
          {label}
        </label>
        {counter && (
          <span
            aria-live="polite"
            className={`mb-1 text-xs tabular-nums ${counter.ok ? 'font-medium text-emerald-700' : 'text-slate-500'}`}
          >
            {counter.text}
          </span>
        )}
      </div>
      <div className="relative">
        <input
          id={id}
          data-autofocus={autoFocus || undefined}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint}
          className={`${INPUT_CLS} pr-12 ${error ? 'border-red-400!' : ''}`}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-btn text-slate-500 hover:text-slate-700"
        >
          {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : (
        rule && (
          <p id={`${id}-rule`} className="mt-1 text-xs text-slate-500">
            {rule}
          </p>
        )
      )}
    </div>
  );
}
