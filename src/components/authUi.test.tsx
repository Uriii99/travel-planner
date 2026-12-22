// @vitest-environment jsdom
/**
 * UI tests for the password eye toggle (LoginPage) and the account menu — the review's
 * missing component coverage. Real zustand stores are driven via setState; no network
 * happens because we never submit forms or click the logout actions.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../features/auth/LoginPage';
import { APP_VERSION } from '../lib/version';
import { AccountMenu } from './AccountMenu';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { stubDialog, stubMatchMedia } from '../test/jsdom';

afterEach(cleanup);
beforeEach(() => stubMatchMedia(false)); // LoginPage picks its layout by media query

describe('password eye toggle', () => {
  it('switches the input type and aria-label both ways', () => {
    render(<LoginPage />);
    const input = document.querySelector<HTMLInputElement>('input[type="password"]');
    expect(input).not.toBeNull();

    const toggle = screen.getByRole('button', { name: 'Hiện mật khẩu' });
    // The changing label carries the state; aria-pressed on top would be read twice
    // ("Ẩn mật khẩu, đang bật") — review PR #37.
    expect(toggle.hasAttribute('aria-pressed')).toBe(false);
    fireEvent.click(toggle);
    expect(document.querySelector('input[type="text"]#password')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Ẩn mật khẩu' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn mật khẩu' }));
    expect(document.querySelector('input[type="password"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Hiện mật khẩu' })).toBeDefined();
  });
});

describe('AccountMenu', () => {
  it('opens with focus on the first item, arrow-keys move focus, Escape closes', () => {
    useAuth.setState({
      status: 'authed',
      user: { id: 'u1', username: 'bob' },
    } as never);
    render(<AccountMenu />);

    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    // Issue #99: "Góp ý / Báo lỗi" is the first item now; issue #109 "Đổi mật khẩu" second.
    const first = screen.getByRole('menuitem', { name: 'Góp ý / Báo lỗi' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    const second = screen.getByRole('menuitem', { name: /^Đổi mật khẩu/ });
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(document, { key: 'End' });
    expect(document.activeElement).toBe(
      screen.getByRole('menuitem', { name: 'Cài lên màn hình chính' }),
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('shows the app version as the last line, outside role="menu"', () => {
    useAuth.setState({
      status: 'authed',
      user: { id: 'u1', username: 'bob' },
    } as never);
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    const menu = screen.getByRole('menu');
    // A menu owns menuitems only (review PR #27): the version line follows it in the popover.
    expect(menu.textContent).not.toContain('Phiên bản');
    expect(menu.nextElementSibling?.textContent).toBe(`Phiên bản ${APP_VERSION}`);
    // #install-guide: the account menu gained one item (Cài lên màn hình chính); issue #99
    // another (Góp ý / Báo lỗi); issue #109 another (Đổi mật khẩu).
    expect(screen.getAllByRole('menuitem')).toHaveLength(7);
  });
});

describe('version on the login screen', () => {
  it.each([false, true])('prints the version in the bottom corner (desktop=%s)', (desktop) => {
    stubMatchMedia(desktop);
    render(<LoginPage />);
    // Compared with APP_VERSION, not a literal "dev": the deploy job runs these tests with
    // RELEASE set (review PR #27).
    expect(screen.getByText(APP_VERSION)).toBeDefined();
  });
});

// Issue #45: delete the account — typed username + password, own dialog, offline-safe.
describe('Xóa tài khoản', () => {
  const open = (deleteAccount = vi.fn(async () => null as string | null)) => {
    stubDialog();
    useAuth.setState({
      status: 'authed',
      user: { id: 'u1', username: 'Bob.T' },
      deleteAccount,
    } as never);
    useSync.setState({ online: true, meta: {} } as never);
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản Bob.T' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Xóa tài khoản/ }));
    return deleteAccount;
  };
  const type = (label: RegExp | string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const submit = async () => {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa tài khoản vĩnh viễn' }));
    });
  };

  it('is set apart from the sign-out items and opens its own dialog', () => {
    open();
    expect(screen.getByRole('dialog', { name: 'Xóa tài khoản' })).toBeDefined();
    expect(screen.getByText(/Không khôi phục được/)).toBeDefined();
  });

  it('refuses a username that is not exactly the account’s (case-sensitive)', async () => {
    const del = open();
    type(/Gõ tên đăng nhập/, 'bob.t');
    type('Mật khẩu hiện tại', 'mot-mat-khau-dai');
    await submit();
    expect(del).not.toHaveBeenCalled();
    expect(screen.getByText(/Gõ đúng tên đăng nhập “Bob.T”/)).toBeDefined();
  });

  it('sends the exact username and password; a server error stays in the dialog', async () => {
    const del = open(vi.fn(async () => 'Tên đăng nhập hoặc mật khẩu không đúng.'));
    type(/Gõ tên đăng nhập/, 'Bob.T');
    type('Mật khẩu hiện tại', 'mot-mat-khau-dai');
    await submit();
    expect(del).toHaveBeenCalledWith('Bob.T', 'mot-mat-khau-dai');
    expect(screen.getByRole('alert').textContent).toContain('mật khẩu không đúng');
  });

  it('offline: the delete button is disabled and says why', () => {
    open();
    act(() => useSync.setState({ online: false } as never));
    expect(
      (screen.getByRole('button', { name: 'Xóa tài khoản vĩnh viễn' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText('Cần mạng để xóa tài khoản trên máy chủ.')).toBeDefined();
  });

  it('a missing password is flagged next to its field, not in the general alert', async () => {
    const del = open();
    type(/Gõ tên đăng nhập/, 'Bob.T');
    await submit();
    expect(del).not.toHaveBeenCalled();
    const field = screen.getByLabelText('Mật khẩu hiện tại');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(field.getAttribute('aria-describedby')!)!.textContent).toBe(
      'Nhập mật khẩu hiện tại.',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('closing hands focus back to the account button', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog', { name: 'Xóa tài khoản' })).toBeNull();
    // Deferred past the native <dialog> close(): the browser's own focus restoration runs
    // synchronously in close() and would otherwise win over the hand-back.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tài khoản Bob.T' }));
  });
});
