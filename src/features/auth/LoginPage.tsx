import {
  Banknote,
  Compass,
  Eye,
  FileSpreadsheet,
  EyeOff,
  Loader2,
  Map as MapIcon,
  ShieldCheck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../store/auth';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-200';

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
          placeholder="Nhập mật khẩu"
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
          className="w-full rounded-xl bg-brand-600 py-2.5 font-medium text-white hover:bg-brand-700"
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
          className="mb-6 flex gap-6 border-b border-slate-200"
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
              className={`-mb-px border-b-[3px] pb-2.5 text-lg font-semibold transition ${
                mode === t
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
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
            className="text-sm text-brand-600 hover:underline"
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
            placeholder="Nhập tên đăng nhập"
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

        {mode === 'login' && (
          <button
            type="button"
            onClick={() => switchMode('reset')}
            className="text-sm font-medium text-brand-600 hover:underline"
          >
            Quên mật khẩu?
          </button>
        )}
        {mode === 'reset' && (
          <p className="text-xs text-slate-500">
            Mã khôi phục do người quản lý app giữ — nếu bạn không có, nhờ họ đặt lại mật khẩu giúp.
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white shadow-sm hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          {mode === 'login'
            ? 'Đăng nhập'
            : mode === 'register'
              ? 'Tạo tài khoản'
              : 'Đặt lại mật khẩu'}
        </button>

        {mode !== 'reset' && (
          <p className="text-center text-sm text-slate-600">
            {mode === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="font-medium text-brand-600 hover:underline"
            >
              {mode === 'login' ? 'Đăng ký ngay' : 'Đăng nhập'}
            </button>
          </p>
        )}
      </form>
    </Shell>
  );
}

const FEATURES = [
  { icon: MapIcon, label: 'Lịch trình & Bản đồ' },
  { icon: Banknote, label: 'Quản lý chi tiêu' },
  { icon: FileSpreadsheet, label: 'Nhập từ Excel/Sheets' },
] as const;

/**
 * "Sổ Tay Hành Trình" entrance (GĐ 6 UI-1, owner's mockup): a landscape panel on the left
 * (top banner on phones) and the form card on warm paper. The photo is self-hosted
 * (public/img, Pexels licence, credited below), decorative (alt=""), not precached —
 * when it cannot load, the teal gradient behind it is the fallback.
 */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className="relative isolate flex h-64 flex-col justify-end overflow-hidden bg-gradient-to-br from-brand-700 to-brand-900 px-6 pb-12 text-white sm:h-72 lg:h-auto lg:min-h-dvh lg:items-center lg:justify-center lg:px-12 lg:pb-0">
        <img
          src="/img/login-ha-giang.webp"
          alt=""
          decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_65%] lg:object-[50%_30%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-b from-black/10 via-black/25 to-black/65 lg:from-black/25 lg:via-black/30 lg:to-black/55"
        />
        <div className="flex items-center gap-3 lg:flex-col lg:gap-4 lg:text-center">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-white/90 bg-white/10 backdrop-blur-sm lg:h-20 lg:w-20">
            <Compass className="h-7 w-7 lg:h-11 lg:w-11" strokeWidth={1.6} />
          </span>
          <div>
            <h1 className="text-3xl font-bold tracking-tight drop-shadow lg:text-5xl">
              Sổ Tay Hành Trình
            </h1>
            <p className="mt-1 max-w-md text-sm text-white/90 drop-shadow lg:mt-4 lg:text-lg">
              Khám phá, sắp xếp và quản lý mọi hành trình của bạn một cách dễ dàng.
            </p>
          </div>
        </div>
        <ul className="mt-8 hidden flex-wrap justify-center gap-3 lg:flex">
          {FEATURES.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center gap-2 rounded-full border border-white/40 bg-white/15 px-4 py-2 text-sm backdrop-blur-sm"
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
        <p className="absolute top-2 right-3 text-[10px] text-white/70 lg:top-auto lg:bottom-2">
          Ảnh: maxed. RAW · Pexels — Hà Giang
        </p>
      </section>

      <main className="relative -mt-8 flex justify-center px-4 pb-10 lg:mt-0 lg:items-center lg:px-10 lg:pb-0">
        <div className="relative w-full max-w-md rounded-2xl bg-white p-6 pb-10 shadow-xl shadow-slate-900/5 sm:p-8 sm:pb-12">
          {children}
          <span className="absolute -bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-200 bg-paper px-3 py-1.5 text-xs whitespace-nowrap text-slate-600 shadow-sm">
            <ShieldCheck size={14} aria-hidden="true" />
            Bảo mật & Offline
          </span>
        </div>
      </main>
    </div>
  );
}
