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
    const call = vi.spyOn(api, 'changePassword').mockResolvedValue(undefined);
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

  it('no answer and the session is dead: unclear — try the new password, then the old', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new TypeError('Failed to fetch'));
    vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain(
      'không rõ mật khẩu đã được đổi hay chưa',
    );
    // Still open, so the message is read; the next request signs out as usual.
    expect(useAuth.getState().status).toBe('authed');
  });

  it('no answer and /me unreachable too: still unclear, never "cần mạng"', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new TypeError('Failed to fetch'));
    vi.spyOn(api, 'me').mockRejectedValue(new TypeError('Failed to fetch'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('thử mật khẩu mới trước');
  });

  it('no answer, even with the session still alive: unclear — the server may still be at it', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new TypeError('Failed to fetch'));
    vi.spyOn(api, 'me').mockResolvedValue({ user: useAuth.getState().user! });
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('không rõ');
    expect(api.me).not.toHaveBeenCalled();
  });

  it('signed out before the answer came: no hold is left behind for later sessions', async () => {
    let fail!: (e: unknown) => void;
    vi.spyOn(api, 'changePassword').mockReturnValue(new Promise((_, r) => (fail = r)));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    // A sync 401 signs out first; the menu and the dialog go.
    act(() => {
      useAuth.getState().expire();
    });
    cleanup();
    await act(async () => {
      fail(new TypeError('Failed to fetch'));
    });
    // Signed in again: a later 401 must still sign out.
    useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'bob' }, expired: false });
    act(() => {
      useAuth.getState().expire();
    });
    expect(useAuth.getState().status).toBe('guest');
  });

  it("another tab's later change keeps its mark when this one settles", async () => {
    let finish!: () => void;
    vi.spyOn(api, 'changePassword').mockReturnValue(new Promise((r) => (finish = r)));
    const pending = useAuth.getState().changePassword(OLD, NEW);
    const theirs = `${Date.now()}:other-tab`;
    localStorage.setItem('travel-planner:password-change', theirs);
    finish();
    await pending;
    await Promise.resolve();
    expect(localStorage.getItem('travel-planner:password-change')).toBe(theirs);
    localStorage.removeItem('travel-planner:password-change');
  });

  it('a sync 401 during the change re-checks only after it settles (new cookie by then)', async () => {
    let finish!: () => void;
    vi.spyOn(api, 'changePassword').mockReturnValue(new Promise((r) => (finish = r)));
    // The old cookie is dead until the change answers; afterwards the new one is in.
    let changed = false;
    vi.spyOn(api, 'me').mockImplementation(() =>
      changed
        ? Promise.resolve({ user: useAuth.getState().user! })
        : Promise.reject(new ApiError(401, 'x')),
    );
    const pending = useAuth.getState().changePassword(OLD, NEW);
    const recheck = useAuth.getState().expireUnlessRotated();
    await Promise.resolve();
    expect(api.me).not.toHaveBeenCalled();
    changed = true;
    finish();
    await act(async () => {
      expect(await pending).toBeNull();
      expect(await recheck).toBe(false);
    });
    expect(useAuth.getState().status).toBe('authed');
  });

  it('a 200 whose body is lost is still a success (its cookie came with the headers)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":tr', { status: 200 }));
    await expect(api.changePassword(OLD, NEW)).resolves.toBeUndefined();
  });

  it('another tab changing the password: a 401 re-check here waits for its mark to go', async () => {
    vi.spyOn(api, 'me').mockResolvedValue({ user: useAuth.getState().user! });
    localStorage.setItem('travel-planner:password-change', String(Date.now()));
    let done = false;
    const recheck = useAuth
      .getState()
      .expireUnlessRotated()
      .then((v) => {
        done = true;
        return v;
      });
    await new Promise((r) => setTimeout(r, 300));
    expect(done).toBe(false);
    expect(api.me).not.toHaveBeenCalled();
    localStorage.removeItem('travel-planner:password-change');
    expect(await recheck).toBe(false);
    expect(api.me).toHaveBeenCalledTimes(1);
  });

  it('"không rõ" on screen: a sign-out waits until the dialog is closed', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new TypeError('Failed to fetch'));
    vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    act(() => {
      useAuth.getState().expire(); // e.g. a sync 401
    });
    expect(useAuth.getState().status).toBe('authed');
    expect(screen.getByRole('alert').textContent).toContain('không rõ');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    });
    expect(useAuth.getState().status).toBe('guest');
  });

  it('cannot be closed while the change is on its way — its answer must be shown', async () => {
    let fail!: (e: unknown) => void;
    vi.spyOn(api, 'changePassword').mockReturnValue(new Promise((_, r) => (fail = r)));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect((screen.getByRole('button', { name: 'Hủy' }) as HTMLButtonElement).disabled).toBe(true);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    });
    expect(screen.getByRole('dialog', { name: 'Đổi mật khẩu' })).toBeTruthy();
    await act(async () => {
      fail(new ApiError(429, 'Too many'));
    });
    expect(screen.getByRole('alert').textContent).toContain('Thử quá nhiều lần');
  });

  it('a 5xx is unclear too: the write may have committed before the error', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(new ApiError(500, 'Internal'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('thử mật khẩu mới trước');
  });

  it('after an unclear try, a 401 on the retry keeps the advice on which password to try', async () => {
    const call = vi
      .spyOn(api, 'changePassword')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new ApiError(401, 'Unauthorized'));
    vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    openDialog();
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    await submit();
    expect(call).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('alert').textContent).toContain('thử mật khẩu mới trước');
    expect(screen.getByRole('alert').textContent).not.toContain('Phiên đăng nhập hết hạn');
  });

  it('closed natively mid-change (a second Esc): shown again, never left hidden', async () => {
    vi.spyOn(api, 'changePassword').mockReturnValue(new Promise(() => {}));
    const dialog = openDialog() as HTMLDialogElement;
    type('Mật khẩu hiện tại', OLD);
    type('Mật khẩu mới', NEW);
    await submit();
    act(() => {
      dialog.close();
      fireEvent(dialog, new Event('close'));
    });
    expect(dialog.hasAttribute('open')).toBe(true);
  });

  it('the change request is capped in time (a stalled one ends as "không rõ")', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    await api.changePassword(OLD, NEW);
    expect(fetch.mock.calls[0]![1]!.signal).toBeInstanceOf(AbortSignal);
  });

  it('a tab closed mid-change takes its mark with it', () => {
    vi.spyOn(api, 'changePassword').mockReturnValue(new Promise(() => {}));
    void useAuth.getState().changePassword(OLD, NEW);
    expect(localStorage.getItem('travel-planner:password-change')).toBeTruthy();
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('travel-planner:password-change')).toBeNull();
  });
});
