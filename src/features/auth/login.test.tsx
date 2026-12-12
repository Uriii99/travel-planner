// @vitest-environment jsdom
/**
 * Polish GĐ 6: login screen on phones (issue #16, option A) and password feedback
 * (issue #17 + T3) — the rule is only "≥ 12 characters", shown live, and every error
 * lands on its own field instead of a silently greyed-out button.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  credentialErrors,
  passwordCounter,
  passwordError,
  usernameError,
} from '../../lib/authValidation';
import { INVALID_INPUT, useAuth } from '../../store/auth';
import { stubMatchMedia } from '../../test/jsdom';
import { LoginPage } from './LoginPage';

const register = vi.fn(async () => null as string | null);
const login = vi.fn(async () => null as string | null);
const resetPassword = vi.fn(async () => null as string | null);

beforeEach(() => {
  stubMatchMedia(false);
  register.mockClear();
  login.mockClear();
  resetPassword.mockClear();
  useAuth.setState({ register, login, resetPassword } as never);
});
afterEach(cleanup);

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = async (name: RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('authValidation (client copy of the Worker rules)', () => {
  it('password: only the length matters (no upper/lower/symbol rule)', () => {
    expect(passwordError('', 'register')).toBe('Nhập mật khẩu.');
    expect(passwordError('ngan', 'register')).toBe('Còn thiếu 8 ký tự (tối thiểu 12).');
    expect(passwordError('motcumtudaidenhonmuoihai', 'register')).toBeUndefined();
    expect(passwordError('ngan', 'login')).toBeUndefined(); // login never hints the rule
  });

  it('counter: "N/12" → "12/12 ✓" → "N ký tự ✓"', () => {
    expect(passwordCounter('a'.repeat(7))).toEqual({ text: '7/12', ok: false });
    expect(passwordCounter('a'.repeat(12))).toEqual({ text: '12/12 ✓', ok: true });
    expect(passwordCounter('a'.repeat(15))).toEqual({ text: '15 ký tự ✓', ok: true });
    expect(passwordCounter('a'.repeat(201)).ok).toBe(false);
  });

  it('username follows the server regex; errors come per field', () => {
    expect(usernameError('an')).toMatch(/ít nhất 3/);
    expect(usernameError('Bé Na')).toBe('Chỉ dùng chữ không dấu, số và . _ -');
    expect(usernameError(' An.Le ')).toBeUndefined(); // trimmed + lower-cased like the server
    expect(credentialErrors({ username: 'an', password: 'ngan', code: '' }, 'register')).toEqual({
      username: 'Tên đăng nhập cần ít nhất 3 ký tự.',
      password: 'Còn thiếu 8 ký tự (tối thiểu 12).',
      code: 'Nhập mã mời.',
    });
  });
});

describe('Tạo tài khoản / Đặt lại mật khẩu (issue #17, T3)', () => {
  it('live counter while typing, green tick at 12', () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tạo tài khoản' }));
    const counter = screen.getByTestId('password-counter');
    expect(counter.textContent).toBe('0/12');
    type('Mật khẩu', 'mat-khau');
    expect(counter.textContent).toBe('8/12');
    type('Mật khẩu', 'mat-khau-dai');
    expect(counter.textContent).toBe('12/12 ✓');
    expect(counter.className).toContain('text-emerald-700');
  });

  it('a short password is explained on its field — the button is never silently dead', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tạo tài khoản' }));
    type('Tên đăng nhập', 'an.le');
    type('Mật khẩu', 'mat-khau');
    type('Mã mời', 'ma-moi');
    const button = screen.getByRole('button', { name: 'Tạo tài khoản' });
    expect(button).toHaveProperty('disabled', false);
    await submit(/^Tạo tài khoản$/);
    expect(register).not.toHaveBeenCalled();
    const pw = screen.getByLabelText('Mật khẩu');
    expect(pw.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Còn thiếu 4 ký tự (tối thiểu 12).')).toBeDefined();
    expect(document.activeElement).toBe(pw);
    // Fixing the field clears its error right away.
    type('Mật khẩu', 'mat-khau-dai-hon');
    expect(screen.queryByText(/Còn thiếu/)).toBeNull();
    await submit(/^Tạo tài khoản$/);
    expect(register).toHaveBeenCalledWith('an.le', 'mat-khau-dai-hon', 'ma-moi');
  });

  it('each missing field gets its own message; focus goes to the first', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tạo tài khoản' }));
    await submit(/^Tạo tài khoản$/);
    expect(screen.getByText('Nhập tên đăng nhập.')).toBeDefined();
    expect(screen.getByText('Nhập mật khẩu.')).toBeDefined();
    expect(screen.getByText('Nhập mã mời.')).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText('Tên đăng nhập'));
  });

  it('a 400 from the server with nothing wrong locally falls back to the general line', async () => {
    register.mockResolvedValueOnce(INVALID_INPUT);
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tạo tài khoản' }));
    type('Tên đăng nhập', 'an.le');
    type('Mật khẩu', 'mat-khau-dai-hon');
    type('Mã mời', 'ma-moi');
    await submit(/^Tạo tài khoản$/);
    expect(screen.getByRole('alert').textContent).toBe(INVALID_INPUT);
  });

  it('Đặt lại mật khẩu has the same counter and names its code "mã khôi phục"', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(screen.getByTestId('password-counter').textContent).toBe('0/12');
    type('Tên đăng nhập', 'an.le');
    type('Mật khẩu', 'mat-khau-dai-hon');
    await submit(/^Đặt lại mật khẩu$/);
    expect(screen.getByText('Nhập mã khôi phục.')).toBeDefined();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('login: no counter, no length rule hinted; a bad username is caught before sending', async () => {
    render(<LoginPage />);
    expect(screen.queryByTestId('password-counter')).toBeNull();
    type('Tên đăng nhập', 'Bé Na');
    type('Mật khẩu', 'x');
    await submit(/^Đăng nhập$/);
    expect(login).not.toHaveBeenCalled();
    expect(screen.getByText('Chỉ dùng chữ không dấu, số và . _ -')).toBeDefined();
  });

  // Issue #34: usernames are case-sensitive — sent exactly as typed, never lowercased.
  // S5: no case-sensitivity hint on the screen any more (owner's call, ROADMAP).
  it('capitals are valid and sent exactly as typed; no case hint is shown', async () => {
    expect(usernameError('TestUser')).toBeUndefined();
    expect(usernameError('Tran.Nhut_99')).toBeUndefined();
    render(<LoginPage />);
    expect(screen.queryByText(/chữ hoa\/thường/)).toBeNull();
    type('Tên đăng nhập', '  TestUser ');
    type('Mật khẩu', 'mot-mat-khau');
    await submit(/^Đăng nhập$/);
    expect(login).toHaveBeenCalledWith('TestUser', 'mot-mat-khau', true);
  });
});

describe('layout (issue #16, option A)', () => {
  it('phone: brand above the card, the three feature chips and "Bảo mật & Offline" below', () => {
    render(<LoginPage />);
    expect(screen.getAllByRole('heading', { name: 'Sổ Tay Chuyến Đi' })).toHaveLength(1);
    const chips = within(screen.getByRole('list', { name: 'Tính năng' }));
    expect(chips.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Lịch trình theo ngày',
      'Chi tiêu & tổng kết',
      'Dùng offline · nhập từ Excel, Sheets',
    ]);
    expect(screen.getByText('Bảo mật & Offline')).toBeDefined();
    // The desk scene is a fixed full-screen CSS background (no image file), out of the
    // document flow, with its uniform dark veil on top.
    const scene = document.querySelector('.login-scene')!;
    expect(scene.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('.login-veil')).toBeTruthy();
    // No photo <img> anywhere — only the bare brand mark (brand-glyph.svg, derived from
    // the PWA icon's source) on a frosted-glass badge.
    expect(document.querySelector('img:not([data-brand-mark])')).toBeNull();
    const marks = document.querySelectorAll('img[data-brand-mark]');
    expect(marks).toHaveLength(1);
    expect(marks[0]!.getAttribute('src')).toBe('/icons/brand-glyph.svg');
    expect(marks[0]!.getAttribute('alt')).toBe('');
  });

  it('desktop: brand on the left over the same full-bleed scene', () => {
    stubMatchMedia(true);
    render(<LoginPage />);
    expect(screen.getAllByRole('heading', { name: 'Sổ Tay Chuyến Đi' })).toHaveLength(1);
    expect(document.querySelector('.login-scene')).toBeTruthy();
    expect(document.querySelector('img:not([data-brand-mark])')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
});
