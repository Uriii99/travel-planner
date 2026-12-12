import {
  ArrowLeft,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  Ticket,
  User,
  UserPlus,
  WalletCards,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  credentialErrors,
  PASSWORD_MIN,
  passwordCounter,
  USERNAME_MAX,
  type CredentialErrors,
} from '../../lib/authValidation';
import { BrandMark } from '../../components/BrandMark';
import { LG_QUERY, useMediaQuery } from '../../lib/useMediaQuery';
import { APP_VERSION } from '../../lib/version';
import { INVALID_INPUT, useAuth } from '../../store/auth';

// pl-11: room for the leading field icon (FieldIcon). Base 16 px text — no zoom on iOS.
const inputCls =
  'w-full rounded-btn border border-field bg-white py-3 pr-3.5 pl-11 text-base outline-none placeholder:text-slate-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-200';
/** Keyboard focus ring for buttons and links (mouse clicks stay ring-free). */
const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2';

/** Decorative icon inside the left edge of an input — the visible label names the field. */
function FieldIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <Icon
      size={18}
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-500"
    />
  );
}

/** A status box with its icon: the icon backs up the colour, it never carries meaning alone. */
function Notice({
  tone,
  icon: Icon,
  role,
  className = '',
  children,
}: {
  tone: 'amber' | 'red' | 'emerald';
  icon: LucideIcon;
  role: 'status' | 'alert';
  className?: string;
  children: ReactNode;
}) {
  const colours = {
    amber: 'bg-amber-50 text-amber-900',
    red: 'bg-red-50 text-red-700',
    emerald: 'bg-emerald-50 text-emerald-800',
  }[tone];
  return (
    <p
      role={role}
      className={`flex items-start gap-2 rounded-chip px-3 py-2.5 text-sm ${colours} ${className}`}
    >
      <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Error under a field (spec §1.6: red text right under the input + aria-invalid). */
function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} className="mt-1 flex items-center gap-1 text-xs font-medium text-red-600">
      <CircleAlert size={13} aria-hidden="true" className="shrink-0" />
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
        <FieldIcon icon={LockKeyhole} />
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Nhập mật khẩu"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : counter ? `${id}-rule` : undefined}
          className={`${inputCls} pr-12! ${error ? 'border-red-400!' : ''}`}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          // 40 px target (skill: touch target) inside the 50 px field. The label itself says
          // the state (Hiện/Ẩn) — no aria-pressed on top, or it would be announced twice.
          className={`absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-chip text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-600 ${focusRing} focus-visible:ring-offset-0`}
        >
          {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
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
  const SubmitIcon = mode === 'login' ? LogIn : mode === 'register' ? UserPlus : KeyRound;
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
        <Notice tone="emerald" icon={CircleCheck} role="status" className="mb-5">
          Đặt lại mật khẩu thành công — đăng nhập bằng mật khẩu mới.
        </Notice>
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-btn bg-brand-400 py-3 font-semibold text-brand-900 shadow-sm transition-colors hover:bg-brand-500 ${focusRing}`}
        >
          <LogIn size={18} aria-hidden="true" />
          Quay lại đăng nhập
        </button>
      </Shell>
    );
  }

  return (
    <Shell>
      {expired && mode === 'login' && (
        <Notice tone="amber" icon={Clock} role="status" className="mb-5">
          Phiên đăng nhập hết hạn — thay đổi chưa đồng bộ vẫn còn, đăng nhập lại để gửi lên.
        </Notice>
      )}
      {offline && mode === 'login' && !expired && (
        <Notice tone="amber" icon={WifiOff} role="status" className="mb-5">
          Đang không có mạng — cần mạng để đăng nhập.
        </Notice>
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
              className={`-mb-px rounded-t-md border-b-[3px] pb-2.5 text-lg font-semibold transition-colors ${focusRing} focus-visible:ring-offset-0 ${
                mode === t
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-title font-semibold">Đặt lại mật khẩu</h2>
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex min-h-11 items-center gap-1 rounded-chip text-sm font-medium text-brand-700 hover:underline ${focusRing}`}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Đăng nhập
          </button>
        </div>
      )}

      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label htmlFor="username" className="mb-1 block text-sm font-medium">
            Tên đăng nhập
          </label>
          <div className="relative">
            <FieldIcon icon={User} />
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
              aria-describedby={
                fieldErrors.username
                  ? 'username-error'
                  : mode !== 'login'
                    ? 'username-rule'
                    : undefined
              }
              className={`${inputCls} ${fieldErrors.username ? 'border-red-400!' : ''}`}
            />
          </div>
          {/* S5 (ROADMAP): no case-sensitivity hint — login shows none, register only the
              allowed characters (the trailing "-" in "(phân biệt…)" read like a dash). */}
          {fieldErrors.username ? (
            <FieldError id="username-error" text={fieldErrors.username} />
          ) : (
            mode !== 'login' && (
              <p id="username-rule" className="mt-1 text-xs text-slate-500">
                3–32 ký tự: chữ không dấu, số và . _ -
              </p>
            )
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
            <div className="relative">
              <FieldIcon icon={mode === 'reset' ? KeyRound : Ticket} />
              <input
                id="invite"
                type="text"
                autoComplete="off"
                placeholder={mode === 'reset' ? 'Nhập mã khôi phục' : 'Nhập mã mời'}
                value={inviteCode}
                onChange={(e) => {
                  setInviteCode(e.target.value);
                  clearField('code');
                }}
                aria-invalid={fieldErrors.code ? true : undefined}
                aria-describedby={fieldErrors.code ? 'invite-error' : 'invite-hint'}
                className={`${inputCls} ${fieldErrors.code ? 'border-red-400!' : ''}`}
              />
            </div>
            {fieldErrors.code ? (
              <FieldError id="invite-error" text={fieldErrors.code} />
            ) : (
              <p id="invite-hint" className="mt-1 text-xs text-slate-500">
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
              className={`min-h-11 rounded-chip text-sm font-medium text-brand-700 hover:underline ${focusRing}`}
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
          <Notice tone="red" icon={CircleAlert} role="alert">
            {error}
          </Notice>
        )}

        <button
          type="submit"
          disabled={busy}
          aria-busy={busy || undefined}
          className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-btn bg-brand-400 py-3 font-semibold text-brand-900 shadow-sm transition-colors hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
        >
          {/* The spinner takes the icon's place: same width, the label does not jump. */}
          {busy ? (
            <Loader2
              size={18}
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <SubmitIcon size={18} aria-hidden="true" />
          )}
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
              className={`rounded-chip font-medium text-brand-700 hover:underline ${focusRing}`}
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
  { icon: CalendarClock, label: 'Lịch trình theo ngày' },
  { icon: WalletCards, label: 'Chi tiêu & tổng kết' },
  { icon: WifiOff, label: 'Dùng offline · nhập từ Excel, Sheets' },
] as const;

function Brand({ large }: { large: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center lg:gap-4">
      {/* Frosted-glass badge (skill: glassmorphism — backdrop blur, light teal tint, 1 px
          white/25 border, a diagonal shine) holding the bare mark: the solid teal app tile sat on the
          teal-tinted photo like a sticker. Same glass family as the feature chips. */}
      <span
        className={`relative isolate flex shrink-0 items-center justify-center overflow-hidden rounded-[26%] bg-brand-300/20 shadow-xl ring-1 shadow-black/25 ring-white/25 backdrop-blur-md ${large ? 'h-20 w-20' : 'h-16 w-16'}`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-br from-white/35 via-white/5 to-brand-900/20"
        />
        <BrandMark
          variant="glyph"
          className={`drop-shadow-md ${large ? 'h-14 w-14' : 'h-11 w-11'}`}
        />
      </span>
      <div>
        <h1 className={`font-bold tracking-tight drop-shadow ${large ? 'text-5xl' : 'text-3xl'}`}>
          Sổ Tay Chuyến Đi
        </h1>
        <p
          className={`mx-auto max-w-md text-white/90 drop-shadow ${large ? 'mt-4 text-lg' : 'mt-1.5 text-sm'}`}
        >
          Sắp xếp mọi kế hoạch, công việc và quản lý chi tiêu gọn gàng trên một nơi — hoạt động
          offline.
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
          // Dark glass on both layouts: the photo is a light desk scene (paper, beige
          // wall) — light glass chips would let it wash out the white labels.
          className={`flex items-center rounded-full text-white ${
            compact
              ? 'gap-1.5 border border-white/25 bg-black/45 px-3 py-1.5 text-xs backdrop-blur-md'
              : 'gap-2 border border-white/30 bg-black/35 px-4 py-2 text-sm backdrop-blur-sm'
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
 * The desk scene behind everything — 100% CSS (no image file at all), replacing the
 * planner photo: flat aqua-splash shapes matching the design system. Purely decorative,
 * fixed full-bleed at negative z so content always floats on top; `login-veil` is the
 * uniform dark overlay keeping the white title, chips and card readable (mockup:
 * mockup/login-css-art.html, approved by the owner). No motion, so nothing to reduce.
 */
function Scene() {
  return (
    <>
      <div aria-hidden="true" className="login-scene">
        <div className="obj cup">
          <span className="handle" />
        </div>
        <div className="obj nb">
          <span className="pgl" />
          <span className="pgr" />
          <span className="spine" />
          <div className="wl">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="td">
            <b className="done">
              <i />
            </b>
            <b className="done">
              <i />
            </b>
            <b>
              <i />
            </b>
            <b>
              <i />
            </b>
          </div>
          <span className="tape" />
        </div>
        <div className="obj pencil" />
        <div className="obj map">
          <span className="route" />
          <span className="pin p1" />
          <span className="pin p2" />
        </div>
        <div className="obj note1" />
        <div className="obj note2" />
        <div className="obj ticket" />
        <div className="obj plant">
          <span className="leaf l1" />
          <span className="leaf l2" />
          <span className="leaf l3" />
          <span className="leaf l4" />
          <span className="pot" />
        </div>
        <div className="obj clip" />
      </div>
      <div aria-hidden="true" className="login-veil" />
    </>
  );
}

/**
 * "Sổ Tay Kế Hoạch" entrance, following the owner's mockup (mockup/login-css-art.html).
 * - The CSS desk scene is the FULL-BLEED background of the whole screen on both layouts
 *   (fixed, negative z) — it spans under the form column too, no longer a split with a
 *   separate photo panel. One `login-veil` overlay darkens it uniformly.
 * - Desktop (lg+): brand block left, form card right — both floating on the scene.
 * - Phones: logo + name + tagline, the form card with "Bảo mật & Offline" half-sunk into
 *   its bottom edge, then the three feature chips as a footnote.
 * The card keeps its crisp white glass (`bg-white/94 backdrop-blur`) against the dimmed
 * scene. Layout logic is unchanged: one layout in the DOM at a time (useMediaQuery), all
 * form behaviour identical — only the background and the card's material changed.
 */
function Shell({ children }: { children: React.ReactNode }) {
  const desktop = useMediaQuery(LG_QUERY);

  if (desktop) {
    return (
      <div className="grid min-h-dvh grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Scene />
        <section className="relative flex min-h-dvh flex-col items-center justify-center px-12 text-white">
          <Brand large />
          <Features compact={false} />
          {/* Version bottom-left — same spot as the in-app stamp, so the eye learns one place. */}
          <p className="absolute bottom-2 left-3 text-caption text-white/70">{APP_VERSION}</p>
        </section>
        <main className="flex items-center justify-center px-10">
          <div className="relative w-full max-w-md rounded-card bg-white/94 p-8 pb-12 shadow-xl shadow-slate-900/15 backdrop-blur">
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
      <Scene />
      <main className="relative flex min-h-dvh flex-col items-center px-4 pt-8 pb-8">
        <header className="mb-5 text-white">
          <Brand large={false} />
        </header>
        {/* "Bảo mật & Offline" sits half-sunk into the card's bottom edge, as on desktop —
            floating as a 4th (white) chip it looked foreign among the glass ones. */}
        <div className="relative w-full max-w-md rounded-card bg-white/94 p-6 pb-9 shadow-xl shadow-slate-900/20 backdrop-blur sm:p-8 sm:pb-11">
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
        <p className="absolute bottom-1.5 left-2 text-caption text-white/55">{APP_VERSION}</p>
      </main>
    </div>
  );
}
