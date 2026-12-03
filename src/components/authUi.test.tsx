// @vitest-environment jsdom
/**
 * UI tests for the password eye toggle (LoginPage) and the account menu — the review's
 * missing component coverage. Real zustand stores are driven via setState; no network
 * happens because we never submit forms or click the logout actions.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LoginPage } from '../features/auth/LoginPage';
import { APP_VERSION } from '../lib/version';
import { AccountMenu } from './AccountMenu';
import { useAuth } from '../store/auth';
import { stubMatchMedia } from '../test/jsdom';

afterEach(cleanup);
beforeEach(() => stubMatchMedia(false)); // LoginPage picks its layout by media query

describe('password eye toggle', () => {
  it('switches the input type and aria-label both ways', () => {
    render(<LoginPage />);
    const input = document.querySelector<HTMLInputElement>('input[type="password"]');
    expect(input).not.toBeNull();

    const toggle = screen.getByRole('button', { name: 'Hiện mật khẩu' });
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
    const first = screen.getByRole('menuitem', { name: 'Thoát' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    const second = screen.getByRole('menuitem', { name: /thiết bị khác/ });
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(document, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /xóa dữ liệu/ }));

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
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
  });
});

describe('version on the login screen', () => {
  it.each([false, true])(
    'prints version in the corner opposite the credit (desktop=%s)',
    (desktop) => {
      stubMatchMedia(desktop);
      render(<LoginPage />);
      // Compared with APP_VERSION, not a literal "dev": the deploy job runs these tests with
      // RELEASE set (review PR #27). Credit stays its own short line (review v0.7.1).
      expect(screen.getByText('Ảnh: maxed. RAW · Pexels — Hà Giang')).toBeDefined();
      expect(screen.getByText(APP_VERSION)).toBeDefined();
    },
  );
});
