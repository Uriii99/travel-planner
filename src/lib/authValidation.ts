/**
 * Client copy of the Worker's credential rules (worker/index.ts usernameSchema /
 * passwordSchema / credentialsBody) — the server stays the authority, this only explains
 * WHICH field is wrong (issue #17: the server's 400 just says "Invalid body"). The only
 * password rule is the length: ≥ 12 characters (no upper/lower/symbol rules — long
 * passphrases are the intent; spec §3.1).
 */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 200;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
// Case-SENSITIVE (issue #34): letters of either case, kept exactly as typed.
const USERNAME_RE = /^[A-Za-z0-9._-]+$/;

export type AuthMode = 'login' | 'register' | 'reset';
export type CredentialField = 'username' | 'password' | 'code';
export type CredentialErrors = Partial<Record<CredentialField, string>>;

export function usernameError(raw: string): string | undefined {
  const u = raw.trim();
  if (!u) return 'Nhập tên đăng nhập.';
  if (u.length < USERNAME_MIN) return `Tên đăng nhập cần ít nhất ${USERNAME_MIN} ký tự.`;
  if (u.length > USERNAME_MAX) return `Tên đăng nhập tối đa ${USERNAME_MAX} ký tự.`;
  if (!USERNAME_RE.test(u)) return 'Chỉ dùng chữ không dấu, số và . _ -';
  return undefined;
}

export function passwordError(pw: string, mode: AuthMode): string | undefined {
  if (!pw) return 'Nhập mật khẩu.';
  if (mode === 'login') return undefined; // the server decides; never hint the rules here
  if (pw.length < PASSWORD_MIN)
    return `Còn thiếu ${PASSWORD_MIN - pw.length} ký tự (tối thiểu ${PASSWORD_MIN}).`;
  if (pw.length > PASSWORD_MAX) return `Mật khẩu tối đa ${PASSWORD_MAX} ký tự.`;
  return undefined;
}

export function codeError(code: string, mode: AuthMode): string | undefined {
  if (mode === 'login') return undefined;
  const label = mode === 'reset' ? 'mã khôi phục' : 'mã mời';
  if (!code.trim()) return `Nhập ${label}.`;
  if (code.length > PASSWORD_MAX) return `${label[0]!.toUpperCase()}${label.slice(1)} quá dài.`;
  return undefined;
}

/** Every field error for the current form, in field order (empty object = valid). */
export function credentialErrors(
  v: { username: string; password: string; code: string },
  mode: AuthMode,
): CredentialErrors {
  const out: CredentialErrors = {};
  const u = usernameError(v.username);
  if (u) out.username = u;
  const p = passwordError(v.password, mode);
  if (p) out.password = p;
  const c = codeError(v.code, mode);
  if (c) out.code = c;
  return out;
}

/** "7/12" while short, "12/12 ✓" (or "15 ký tự ✓") once long enough — spec §3.1 / T3. */
export function passwordCounter(pw: string): { text: string; ok: boolean } {
  const n = pw.length;
  if (n < PASSWORD_MIN) return { text: `${n}/${PASSWORD_MIN}`, ok: false };
  if (n > PASSWORD_MAX) return { text: `${n}/${PASSWORD_MAX}`, ok: false };
  return { text: n === PASSWORD_MIN ? `${n}/${PASSWORD_MIN} ✓` : `${n} ký tự ✓`, ok: true };
}
