// @vitest-environment jsdom
/**
 * "Cài lên màn hình chính" guide (account menu): the dialog lists the iPhone/iPad and Android
 * steps, and closes with "Đã hiểu" or the close button. The menu item opens it.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountMenu } from './AccountMenu';
import { InstallGuideDialog } from './InstallGuideDialog';
import { useAuth } from '../store/auth';
import { stubDialog, stubMatchMedia } from '../test/jsdom';

beforeEach(() => {
  stubDialog();
  stubMatchMedia();
});

afterEach(() => {
  cleanup();
});

describe('Cài lên màn hình chính', () => {
  it('the dialog shows the iPhone (Safari) and Android (Chrome) steps', () => {
    render(<InstallGuideDialog open onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Cài lên màn hình chính' })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'iPhone / iPad (Safari)' })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Android (Chrome)' })).toBeDefined();
    expect(screen.getByText('Chọn “Thêm vào MH chính”.')).toBeDefined();
    expect(screen.getByText(/Chọn “Cài đặt ứng dụng”/)).toBeDefined();
  });

  it('"Đã hiểu" closes the dialog', () => {
    const onClose = vi.fn();
    render(<InstallGuideDialog open onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the account menu item opens the guide', () => {
    useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'bob' } } as never);
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cài lên màn hình chính' }));
    expect(screen.getByRole('dialog', { name: 'Cài lên màn hình chính' })).toBeDefined();
  });

  it('says where the Share button is on iPhone and on iPad (review PR #82)', () => {
    render(<InstallGuideDialog open onClose={() => {}} />);
    expect(screen.getByText(/thanh dưới \(iPhone\) hoặc thanh trên \(iPad\)/)).toBeDefined();
  });

  it('the item is ruled off from "Xóa tài khoản…" right above it (review PR #82)', () => {
    useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'bob' } } as never);
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    const item = screen.getByRole('menuitem', { name: 'Cài lên màn hình chính' });
    expect(item.previousElementSibling?.getAttribute('role')).toBe('separator');
  });

  it('already running installed (standalone): no install item (review PR #82)', () => {
    stubMatchMedia(true);
    useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'bob' } } as never);
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    expect(screen.queryByRole('menuitem', { name: 'Cài lên màn hình chính' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: /Xóa tài khoản/ })).toBeDefined();
  });

  it('also covers a computer: Chrome / Edge steps, Firefox not supported (review PR #82)', () => {
    render(<InstallGuideDialog open onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Máy tính (Chrome / Edge)' })).toBeDefined();
    expect(screen.getByText(/cuối thanh địa chỉ/)).toBeDefined();
    expect(screen.getByText(/Firefox chưa hỗ trợ/)).toBeDefined();
  });
});
