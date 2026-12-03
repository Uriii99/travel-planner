// @vitest-environment jsdom
/**
 * Session controls on the client (ROADMAP "Kiểm soát phiên đăng nhập"):
 * S1 "Thoát trên các thiết bị khác" in the account menu, S2 "Ghi nhớ trên máy này" on the
 * login form + the not-remembered device that never opens its data offline.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../features/auth/LoginPage';
import { api, ApiError } from '../lib/api';
import { cachedUserId, clearCachedUser, isEphemeralUser, setCachedUser } from '../lib/userKey';
import { useAuth } from '../store/auth';
import { useToast } from '../store/toast';
import { stubMatchMedia } from '../test/jsdom';
import { AccountMenu } from './AccountMenu';

beforeEach(() => {
  stubMatchMedia(false);
  clearCachedUser();
  useToast.setState({ toast: null });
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
  return screen.getByRole('menuitem', { name: /Thoát trên các thiết bị khác/ });
};

describe('S1 · Thoát trên các thiết bị khác', () => {
  it('sits between "Thoát" and "Thoát và xóa dữ liệu"', () => {
    openMenu();
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'Thoát',
      expect.stringMatching(/^Thoát trên các thiết bị khác/),
      expect.stringMatching(/^Thoát và xóa dữ liệu/),
    ]);
  });

  it('Hủy in the confirm → no API call', () => {
    const call = vi.spyOn(api, 'logoutOthers');
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(openMenu());
    expect(call).not.toHaveBeenCalled();
  });

  it('the confirm says other devices re-login at their next sync and keep unsynced data', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(api, 'logoutOthers').mockResolvedValue({ ok: true });
    const item = openMenu();
    await act(async () => {
      fireEvent.click(item);
    });
    const text = confirm.mock.calls[0]![0] as string;
    expect(text).toMatch(/đăng nhập lại ở lần đồng bộ tới/);
    expect(text).toMatch(/không mất/);
    expect(useToast.getState().toast?.message).toBe('Đã thoát trên các thiết bị khác.');
    expect(useAuth.getState().status).toBe('authed'); // this device stays in
  });

  it('a failure is a toast — this device is NOT signed out', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(api, 'logoutOthers').mockRejectedValue(new TypeError('Failed to fetch'));
    const item = openMenu();
    await act(async () => {
      fireEvent.click(item);
    });
    expect(useToast.getState().toast?.message).toBe(
      'Không kết nối được máy chủ — thử lại khi có mạng.',
    );
    expect(useAuth.getState().status).toBe('authed');

    vi.spyOn(api, 'logoutOthers').mockRejectedValue(new ApiError(500, 'x'));
    await act(async () => {
      expect(await useAuth.getState().logoutOthers()).toBe('Máy chủ đang gặp sự cố — thử lại sau.');
    });
    expect(useAuth.getState().status).toBe('authed');
  });

  it('offline: disabled, with the reason', () => {
    useAuth.setState({ unreachable: true });
    const item = openMenu() as HTMLButtonElement;
    expect(item.disabled).toBe(true);
    expect(item.textContent).toContain('Cần mạng để làm việc này');
  });
});

describe('S2 · Ghi nhớ trên máy này', () => {
  it('ticked by default on Đăng nhập only; the choice reaches login()', async () => {
    useAuth.setState({ status: 'guest', user: null });
    const login = vi.fn(async () => 'x');
    useAuth.setState({ login });
    render(<LoginPage />);
    const box = screen.getByRole('checkbox', { name: 'Ghi nhớ trên máy này' }) as HTMLInputElement;
    expect(box.checked).toBe(true);

    fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: 'bob' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'mat-khau-dai-12' } });
    fireEvent.click(box); // shared machine
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    });
    expect(login).toHaveBeenCalledWith('bob', 'mat-khau-dai-12', false);

    fireEvent.click(screen.getByRole('tab', { name: 'Tạo tài khoản' }));
    expect(screen.queryByRole('checkbox', { name: 'Ghi nhớ trên máy này' })).toBeNull();
  });

  it('api.login sends remember in the body', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ user: { id: 'u1', username: 'bob' } }), { status: 200 }),
      );
    await api.login('bob', 'pw', false);
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({
      username: 'bob',
      password: 'pw',
      remember: false,
    });
  });

  it('the flag: set by a not-remembered sign-in, kept by the /me re-pin, cleared on logout', () => {
    setCachedUser('u1', 'bob', true);
    expect(isEphemeralUser()).toBe(true);
    setCachedUser('u1', 'bob'); // what check() does after every successful /me
    expect(isEphemeralUser()).toBe(true);
    setCachedUser('u1', 'bob', false); // a remembered sign-in
    expect(isEphemeralUser()).toBe(false);
    setCachedUser('u1', 'bob', true);
    clearCachedUser();
    expect(isEphemeralUser()).toBe(false);
  });

  describe('start-up check()', () => {
    beforeEach(() => useAuth.setState({ status: 'unknown', user: null }));

    it('remembered + no network → straight into the device data (offline-first)', async () => {
      setCachedUser('u1', 'bob', false);
      vi.spyOn(api, 'me').mockRejectedValue(new TypeError('Failed to fetch'));
      await act(async () => {
        await useAuth.getState().check();
      });
      expect(useAuth.getState()).toMatchObject({ status: 'authed', unreachable: true });
    });

    it('NOT remembered + no network → login screen, says a connection is needed', async () => {
      setCachedUser('u1', 'bob', true);
      vi.spyOn(api, 'me').mockRejectedValue(new TypeError('Failed to fetch'));
      await act(async () => {
        await useAuth.getState().check();
      });
      expect(useAuth.getState()).toMatchObject({ status: 'guest', unreachable: true });
      render(<LoginPage />);
      expect(screen.getByRole('status').textContent).toBe(
        'Đang không có mạng — cần mạng để đăng nhập.',
      );
    });

    it('NOT remembered + 401 (browser was closed) → account pin forgotten', async () => {
      setCachedUser('u1', 'bob', true);
      vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
      await act(async () => {
        await useAuth.getState().check();
      });
      expect(useAuth.getState().status).toBe('guest');
      expect(cachedUserId()).toBeNull();
    });

    it('remembered + 401 keeps the pin (unchanged behaviour)', async () => {
      setCachedUser('u1', 'bob', false);
      vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
      await act(async () => {
        await useAuth.getState().check();
      });
      expect(cachedUserId()).toBe('u1');
    });

    it('NOT remembered: "Mở dữ liệu trên máy" does nothing', () => {
      setCachedUser('u1', 'bob', true);
      useAuth.setState({ status: 'guest', serverError: true });
      act(() => {
        useAuth.getState().openLocal();
      });
      expect(useAuth.getState().status).toBe('guest');
    });
  });
});
