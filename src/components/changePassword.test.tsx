// @vitest-environment jsdom
/** Issue #109 "Đổi mật khẩu": the account menu entry and its dialog. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { useToast } from '../store/toast';
import { stubDialog, stubMatchMedia } from '../test/jsdom';
import { AccountMenu } from './AccountMenu';

const OLD = 'mat-khau-cu-that-dai';
const NEW = 'mat-khau-moi-that-dai';

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  useToast.setState({ toast: null });
  useSync.setState({ online: true });
  useAuth.setState({
    status: 'authed',
    user: { id: 'u1', username: 'bob' },
    unreachable: false,
    serverError: false,
    expired: false,
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const openMenu = () => {
  render(<AccountMenu />);
  fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
  return screen.getByRole('menuitem', { name: /^Đổi mật khẩu/ });
};
const openDialog = () => {
  fireEvent.click(openMenu());
  return screen.getByRole('dialog', { name: 'Đổi mật khẩu' });
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
  });
};

describe('#109 · Đổi mật khẩu', () => {
  it('is off while offline, with the reason', () => {
    useSync.setState({ online: false });
    const item = openMenu();
    expect(item).toHaveProperty('disabled', true);
    expect(item.textContent).toContain('Cần mạng để làm việc này');
  });

  it('checks the fields before calling the server', async () => {
    const call = vi.spyOn(api, 'changePassword');
    openDialog();
    await submit();
    expect(screen.getByText('Nhập mật khẩu hiện tại.')).toBeTruthy();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', 'ngan');
    await submit();
    expect(screen.getByText(/Còn thiếu 8 ký tự/)).toBeTruthy();
    type('Mật khẩu mới', OLD);
    await submit();
    expect(screen.getByText('Mật khẩu mới phải khác mật khẩu hiện tại.')).toBeTruthy();
    expect(call).not.toHaveBeenCalled();
  });

  it('success: closes, says other devices were signed out, keeps this session', async () => {
    const call = vi.spyOn(api, 'changePassword').mockResolvedValue({ ok: true });
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(call).toHaveBeenCalledWith(OLD, NEW);
    expect(screen.queryByRole('dialog', { name: 'Đổi mật khẩu' })).toBeNull();
    expect(useToast.getState().toast?.message).toBe(
      'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.',
    );
    expect(useAuth.getState().status).toBe('authed');
  });

  it('a wrong current password shows under that field and clears it', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(
      new ApiError(403, 'Invalid credentials', { error: 'Invalid credentials' }),
    );
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    const field = screen.getByLabelText('Mật khẩu hiện tại') as HTMLInputElement;
    expect(field.value).toBe('');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Mật khẩu hiện tại không đúng.').id).toBe('cp-current-error');
    expect(screen.getByRole('dialog', { name: 'Đổi mật khẩu' })).toBeTruthy();
  });

  it('another 403 (the Origin check) is not "wrong password": the field is kept', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(
      new ApiError(403, 'Forbidden', { error: 'Forbidden' }),
    );
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    const field = screen.getByLabelText('Mật khẩu hiện tại') as HTMLInputElement;
    expect(field.value).toBe(OLD);
    expect(screen.queryByText('Mật khẩu hiện tại không đúng.')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Máy chủ từ chối yêu cầu');
  });

  it('too many attempts: a general message, the dialog stays', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new ApiError(429, 'Too many'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('Thử quá nhiều lần');
  });

  it('changed on another device meanwhile (409): says nothing was changed', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new ApiError(409, 'Changed elsewhere'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('chưa đổi gì');
    expect(useToast.getState().toast).toBeNull();
  });

  it('answer lost: the session is dead → may be changed, use the new password', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new TypeError('Failed to fetch'));
    vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('dùng mật khẩu mới');
    // Still open, so the message is read; the next request signs out as usual.
    expect(useAuth.getState().status).toBe('authed');
  });

  it('no answer and the session still alive: nothing was changed — "cần mạng"', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new TypeError('Failed to fetch'));
    vi.spyOn(api, 'me').mockRejectedValue(new TypeError('Failed to fetch'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('cần mạng để đổi mật khẩu');
  });
});
