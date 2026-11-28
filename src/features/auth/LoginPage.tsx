import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../store/auth';

const inputCls =
  'w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200';

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  hint,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hint?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        Mật khẩu
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          required
          minLength={12}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputCls} pr-11`}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-600"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

/** Login / register / reset-password screen shown until a valid session exists. */
export function LoginPage() {
  const login = useAuth((s) => s.login);
  const register = useAuth((s) => s.register);
  const resetPassword = useAuth((s) => s.resetPassword);
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);

  const switchMode = (m: 'login' | 'register' | 'reset') => {
    setMode(m);
    setError(null);
    setResetDone(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const uname = username.trim().toLowerCase();
    const err =
      mode === 'login'
        ? await login(uname, password)
        : mode === 'register'
          ? await register(uname, password, inviteCode)
          : await resetPassword(uname, password, inviteCode);
    setBusy(false);
    if (err) {
      setError(err);
      setPassword('');
    } else if (mode === 'reset') {
      setResetDone(true);
      setPassword('');
    }
    // login/register success reloads the page inside the store action.
  };

  const needsInvite = mode !== 'login';
  const canSubmit =
    username.trim().length >= 3 &&
    password.length >= 12 &&
    (!needsInvite || inviteCode.trim().length > 0) &&
    !busy;

  if (mode === 'reset' && resetDone) {
    return (
      <Shell>
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
          Đặt lại mật khẩu thành công — đăng nhập bằng mật khẩu mới.
        </p>
        <button
          type="button"
          onClick={() => switchMode('login')}
          className="w-full rounded-xl bg-blue-600 py-2.5 font-medium text-white hover:bg-blue-700"
        >
          Quay lại đăng nhập
        </button>
      </Shell>
    );
  }

  return (
    <Shell>
      {mode !== 'reset' ? (
        <div
          role="tablist"
          aria-label="Đăng nhập hoặc tạo tài khoản"
          className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
        >
          {(
            [
              ['login', 'Đăng nhập'],
              ['register', 'Tạo tài khoản'],
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              role="tab"
              aria-selected={mode === t}
              onClick={() => switchMode(t)}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                mode === t
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-semibold">Đặt lại mật khẩu</h2>
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="text-sm text-blue-600 hover:underline"
          >
            ← Đăng nhập
          </button>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="username" className="mb-1 block text-sm font-medium">
            Tên đăng nhập
          </label>
          <input
            id="username"
            type="text"
            required
            minLength={3}
            maxLength={32}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={inputCls}
          />
          {mode !== 'login' && (
            <p className="mt-1 text-xs text-slate-400">3–32 ký tự: chữ thường, số và . _ -</p>
          )}
        </div>

        <PasswordInput
          id="password"
          value={password}
          onChange={setPassword}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          hint={mode !== 'login' ? 'Tối thiểu 12 ký tự' : undefined}
        />

        {needsInvite && (
          <div>
            <label htmlFor="invite" className="mb-1 block text-sm font-medium">
              {mode === 'reset' ? 'Mã khôi phục' : 'Mã mời'}
            </label>
            <input
              id="invite"
              type="text"
              required
              autoComplete="off"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              className={inputCls}
            />
            <p className="mt-1 text-xs text-slate-400">
              {mode === 'reset'
                ? 'Mã riêng của người quản trị — hỏi chủ tài khoản chính'
                : 'Mã mời của gia đình — hỏi người quản lý'}
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          {mode === 'login'
            ? 'Đăng nhập'
            : mode === 'register'
              ? 'Tạo tài khoản'
              : 'Đặt lại mật khẩu'}
        </button>

        {mode === 'login' && (
          <button
            type="button"
            onClick={() => switchMode('reset')}
            className="w-full text-center text-sm text-blue-600 hover:underline"
          >
            Quên mật khẩu?
          </button>
        )}
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-center text-xl font-bold">Lên kế hoạch du lịch</h1>
        <p className="mb-6 text-center text-sm text-slate-500">
          Chuyến đi của gia đình, đồng bộ mọi thiết bị
        </p>
        {children}
      </div>
    </div>
  );
}
