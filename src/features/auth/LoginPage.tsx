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
import { useEffect, useState, type FormEvent } from 'react';
import {
  credentialErrors,
  PASSWORD_MIN,
  passwordCounter,
  USERNAME_MAX,
  type CredentialErrors,
} from '../../lib/authValidation';
import { LG_QUERY, useMediaQuery } from '../../lib/useMediaQuery';
import { APP_VERSION } from '../../lib/version';
import { INVALID_INPUT, useAuth } from '../../store/auth';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-200';

/** Error under a field (spec §1.6: red text right under the input + aria-invalid). */
function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} className="mt-1 text-xs font-medium text-red-600">
      {text}
    </p>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  counter,
  error,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  /** Tạo tài khoản / Đặt lại mật khẩu: live "N/12 ✓" (issue #17, T3). */
  counter: boolean;
  error?: string;
}) {
  const [show, setShow] = useState(false);
  const count = passwordCounter(value);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium">
          Mật khẩu
        </label>
        {counter && (
          <span
            data-testid="password-counter"
            aria-live="polite"
            className={`text-xs tabular-nums ${count.ok ? 'font-medium text-emerald-700' : 'text-slate-500'}`}
          >
            {count.text}
          </span>
        )}
      </div>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Nhập mật khẩu"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : counter ? `${id}-rule` : undefined}
          className={`${inputCls} pr-11 ${error ? 'border-red-400!' : ''}`}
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
      {error ? (
        <FieldError id={`${id}-error`} text={error} />
      ) : (
        counter && (
          <p id={`${id}-rule`} className="mt-1 text-xs text-slate-500">
            Tối thiểu {PASSWORD_MIN} ký tự — một cụm từ dài dễ nhớ là tốt nhất.
          </p>
        )
      )}
    </div>
  );
}

/** Login / register / reset-password screen shown until a valid session exists. */
export function LoginPage() {
  const login = useAuth((s) => s.login);
  const register = useAuth((s) => s.register);
  const resetPassword = useAuth((s) => s.resetPassword);
  // T4: here because the session expired while the app was in use — not a first visit,
  // not "offline" (offline keeps the app open). Unsynced changes stay on this device.
  const expired = useAuth((s) => s.expired);
  // On the login screen while offline: signing in needs the server. (A device signed in
  // WITHOUT "Ghi nhớ" lands here offline on purpose — S2.)
  const unreachable = useAuth((s) => s.unreachable);
  // `unreachable` is only set at start-up: once the signal is back the line would lie
  // (review PR #29). Sync is not running here, so follow the browser's own events.
  const [backOnline, setBackOnline] = useState(false);
  useEffect(() => {
    const on = () => setBackOnline(true);
    const off = () => setBackOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  const offline = unreachable && !backOnline;
  // S2: ticked by default (personal phone); untick on a shared machine.
  const [remember, setRemember] = useState(true);
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const [resetDone, setResetDone] = useState(false);

  const switchMode = (m: 'login' | 'register' | 'reset') => {
    setMode(m);
    setError(null);
    setFieldErrors({});
    setResetDone(false);
  };

  /** Show errors on their fields and put the cursor on the first one. */
  const showFieldErrors = (errs: CredentialErrors) => {
    setFieldErrors(errs);
    const first = (['username', 'password', 'code'] as const).find((f) => errs[f]);
    if (first) document.getElementById(first === 'code' ? 'invite' : first)?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // Issue #17: never a silently greyed-out button — say what is missing, on its field.
    const errs = credentialErrors({ username, password, code: inviteCode }, mode);
    if (Object.keys(errs).length > 0) {
      showFieldErrors(errs);
      return;
    }
    setBusy(true);
    setError(null);
    setFieldErrors({});
    // Exactly as typed — usernames are case-sensitive (issue #34).
    const uname = username.trim();
    const err =
      mode === 'login'
        ? await login(uname, password, remember)
        : mode === 'register'
          ? await register(uname, password, inviteCode)
          : await resetPassword(uname, password, inviteCode);
    setBusy(false);
    if (err === INVALID_INPUT) {
      // The server's 400 names no field: point at the one our copy of its rules rejects
      // (e.g. a username with accents or spaces); generic only if none does.
      const serverSide = credentialErrors({ username, password, code: inviteCode }, mode);
      if (Object.keys(serverSide).length > 0) showFieldErrors(serverSide);
      else setError(err);
    } else if (err) {
      setError(err);
      setPassword('');
    } else if (mode === 'reset') {
      setResetDone(true);
      setPassword('');
    }
    // login/register success reloads the page inside the store action.
  };

  const needsInvite = mode !== 'login';
  // A field fixed by typing loses its error right away (the others stay until submit).
  const clearField = (f: keyof CredentialErrors) =>
    setFieldErrors((errs) => {
      if (!errs[f]) return errs;
      const next = { ...errs };
      delete next[f];
      return next;
    });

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
      {expired && mode === 'login' && (
        <p role="status" className="mb-5 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          Phiên đăng nhập hết hạn — thay đổi chưa đồng bộ vẫn còn, đăng nhập lại để gửi lên.
        </p>
      )}
      {offline && mode === 'login' && !expired && (
        <p role="status" className="mb-5 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          Đang không có mạng — cần mạng để đăng nhập.
        </p>
      )}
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

      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label htmlFor="username" className="mb-1 block text-sm font-medium">
            Tên đăng nhập
          </label>
          <input
            id="username"
            type="text"
            maxLength={USERNAME_MAX}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              clearField('username');
            }}
            placeholder="Nhập tên đăng nhập"
            aria-invalid={fieldErrors.username ? true : undefined}
            aria-describedby={fieldErrors.username ? 'username-error' : undefined}
            className={`${inputCls} ${fieldErrors.username ? 'border-red-400!' : ''}`}
          />
          {fieldErrors.username ? (
            <FieldError id="username-error" text={fieldErrors.username} />
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              {mode === 'login'
                ? 'Phân biệt chữ hoa/thường — gõ đúng như lúc tạo tài khoản.'
                : '3–32 ký tự: chữ không dấu, số và . _ - (phân biệt chữ hoa/thường)'}
            </p>
          )}
        </div>

        <PasswordInput
          id="password"
          value={password}
          onChange={(v) => {
            setPassword(v);
            clearField('password');
          }}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          counter={mode !== 'login'}
          error={fieldErrors.password}
        />

        {needsInvite && (
          <div>
            <label htmlFor="invite" className="mb-1 block text-sm font-medium">
              {mode === 'reset' ? 'Mã khôi phục' : 'Mã mời'}
            </label>
            <input
              id="invite"
              type="text"
              autoComplete="off"
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value);
                clearField('code');
              }}
              aria-invalid={fieldErrors.code ? true : undefined}
              aria-describedby={fieldErrors.code ? 'invite-error' : undefined}
              className={`${inputCls} ${fieldErrors.code ? 'border-red-400!' : ''}`}
            />
            {fieldErrors.code ? (
              <FieldError id="invite-error" text={fieldErrors.code} />
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'reset'
                  ? 'Mã riêng của người quản trị — hỏi chủ tài khoản chính'
                  : 'Mã mời của gia đình — hỏi người quản lý'}
              </p>
            )}
          </div>
        )}

        {mode === 'login' && (
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            {/* S2: shared machine → untick: the session ends with the browser and this
                device never opens the data offline. A <label> = the whole line is the target. */}
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 accent-brand-600"
              />
              Ghi nhớ trên máy này
            </label>
            <button
              type="button"
              onClick={() => switchMode('reset')}
              className="min-h-11 text-sm font-medium text-brand-600 hover:underline"
            >
              Quên mật khẩu?
            </button>
          </div>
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
          disabled={busy}
          aria-busy={busy || undefined}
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

const PHOTO = '/img/login-ha-giang.webp';
const CREDIT = 'Ảnh: maxed. RAW · Pexels — Hà Giang';

function Brand({ large }: { large: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center lg:gap-4">
      <span
        className={`flex shrink-0 items-center justify-center rounded-full border-2 border-white/90 bg-white/10 backdrop-blur-sm ${large ? 'h-20 w-20' : 'h-14 w-14'}`}
      >
        <Compass className={large ? 'h-11 w-11' : 'h-8 w-8'} strokeWidth={1.6} />
      </span>
      <div>
        <h1 className={`font-bold tracking-tight drop-shadow ${large ? 'text-5xl' : 'text-3xl'}`}>
          Sổ Tay Hành Trình
        </h1>
        <p
          className={`mx-auto max-w-md text-white/90 drop-shadow ${large ? 'mt-4 text-lg' : 'mt-1.5 text-sm'}`}
        >
          Khám phá, sắp xếp và quản lý mọi hành trình của bạn một cách dễ dàng.
        </p>
      </div>
    </div>
  );
}

function Features({ compact }: { compact: boolean }) {
  return (
    <ul
      aria-label="Tính năng"
      className={`flex flex-wrap justify-center ${compact ? 'gap-2' : 'mt-8 gap-3'}`}
    >
      {FEATURES.map(({ icon: Icon, label }) => (
        <li
          key={label}
          // Phones: darker glass — the bottom of the photo is dense forest texture that
          // showed through the light chips and made the labels hard to read.
          className={`flex items-center rounded-full text-white ${
            compact
              ? 'gap-1.5 border border-white/25 bg-black/45 px-3 py-1.5 text-xs backdrop-blur-md'
              : 'gap-2 border border-white/40 bg-white/15 px-4 py-2 text-sm backdrop-blur-sm'
          }`}
        >
          <Icon size={compact ? 14 : 18} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

const SECURE_CHIP =
  'flex items-center gap-1.5 rounded-full border border-slate-200 bg-paper px-3 py-1.5 text-xs whitespace-nowrap text-slate-600 shadow-sm';

/**
 * "Sổ Tay Hành Trình" entrance, following the owner's mockup (mockup/login_ui.html).
 * - Desktop (lg+): landscape panel on the left, form card on warm paper (GĐ 6 UI-1).
 * - Phones (issue #16, option A): the photo is the BACKGROUND of the whole screen (fixed,
 *   darkened) and everything else floats on it — compass + name + tagline, the form card
 *   with "Bảo mật & Offline" half-sunk into its bottom edge (as on desktop), then the three
 *   feature chips as a footnote and a small credit in the corner. The earlier 256 px photo strip with the
 *   card overlapping it left no room for the chips; out of the document flow the photo
 *   costs no height at all.
 * The photo is self-hosted (public/img, Pexels licence, credited), decorative (alt=""),
 * not precached — when it cannot load, the teal gradient behind it is the fallback.
 */
function Shell({ children }: { children: React.ReactNode }) {
  // One layout in the DOM at a time (not two copies hidden by CSS): a single heading /
  // photo / chip list for screen readers, and the photo element is not duplicated.
  const desktop = useMediaQuery(LG_QUERY);

  if (desktop) {
    return (
      <div className="grid min-h-dvh grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] bg-paper">
        <section className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-brand-700 to-brand-900 px-12 text-white">
          <img
            src={PHOTO}
            alt=""
            decoding="async"
            className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_30%]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-b from-black/25 via-black/30 to-black/55"
          />
          <Brand large />
          <Features compact={false} />
          <p className="absolute right-3 bottom-2 text-[10px] text-white/70">{CREDIT}</p>
          {/* Version mirrors the credit in the opposite corner — appending it to the credit
              line made an over-long string cramped in the corner (review v0.7.1). Same spot
              as the in-app stamp (bottom-left), so the eye learns one place. */}
          <p className="absolute bottom-2 left-3 text-[10px] text-white/70">{APP_VERSION}</p>
        </section>
        <main className="flex items-center justify-center px-10">
          <div className="relative w-full max-w-md rounded-2xl bg-white p-8 pb-12 shadow-xl shadow-slate-900/5">
            {children}
            <span className={`${SECURE_CHIP} absolute -bottom-4 left-1/2 -translate-x-1/2`}>
              <ShieldCheck size={14} aria-hidden="true" />
              Bảo mật & Offline
            </span>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-dvh">
      {/* Full-screen photo behind everything (fixed: it never takes layout height). */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 bg-gradient-to-br from-brand-700 to-brand-900"
      >
        <img
          src={PHOTO}
          alt=""
          decoding="async"
          className="h-full w-full object-cover object-[50%_60%]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/30 to-black/70" />
      </div>
      <main className="relative flex min-h-dvh flex-col items-center px-4 pt-8 pb-8">
        <header className="mb-5 text-white">
          <Brand large={false} />
        </header>
        {/* "Bảo mật & Offline" sits half-sunk into the card's bottom edge, as on desktop —
            floating as a 4th (white) chip it looked foreign among the glass ones. */}
        <div className="relative w-full max-w-md rounded-2xl bg-white/95 p-6 pb-9 shadow-xl shadow-slate-900/10 backdrop-blur sm:p-8 sm:pb-11">
          {children}
          <span className={`${SECURE_CHIP} absolute -bottom-4 left-1/2 -translate-x-1/2`}>
            <ShieldCheck size={14} aria-hidden="true" />
            Bảo mật & Offline
          </span>
        </div>
        {/* A footnote, not a second block: the 3 feature chips (2 + 1, centred). */}
        <div className="mt-8 w-full max-w-md">
          <Features compact />
        </div>
        <p className="absolute right-2 bottom-1.5 text-[9px] text-white/55">{CREDIT}</p>
        <p className="absolute bottom-1.5 left-2 text-[9px] text-white/55">{APP_VERSION}</p>
      </main>
    </div>
  );
}
