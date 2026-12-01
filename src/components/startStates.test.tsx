// @vitest-environment jsdom
/**
 * T4 (spec §3.2): states before entering the app — skeleton on first load, "Mở dữ liệu
 * trên máy" when the server fails but this device has an account, and a distinct line
 * when the session expired during use.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { clearCachedUser, setCachedUser } from '../lib/userKey';
import { useAuth } from '../store/auth';
import { useTrips } from '../store/trips';
import { stubMatchMedia } from '../test/jsdom';

// Authed renders start sync / the trips list — both reach for IndexedDB, absent in jsdom.
vi.mock('../store/sync', async (orig) => ({
  ...(await orig<typeof import('../store/sync')>()),
  startSync: () => {},
}));
vi.mock('../store/templates', async (orig) => ({
  ...(await orig<typeof import('../store/templates')>()),
  loadTemplates: async () => {},
}));

const check = vi.fn(async () => {});

beforeEach(() => {
  stubMatchMedia(false);
  check.mockClear();
  clearCachedUser();
  useAuth.setState({
    status: 'unknown',
    user: null,
    serverError: false,
    unreachable: false,
    expired: false,
    check,
  });
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(cleanup);

describe('first load', () => {
  it('shows the trips-list skeleton (announced as loading), not a lone spinner', () => {
    useTrips.setState({ hydrated: false });
    render(<App />);
    const skeleton = screen.getByTestId('start-skeleton');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('Đang tải dữ liệu…');
  });
});

describe('server error on start', () => {
  it('with an account cached on this device: "Mở dữ liệu trên máy" opens the local data', () => {
    setCachedUser('u1', 'an');
    useAuth.setState({ status: 'guest', serverError: true });
    render(<App />);
    expect(screen.getByText('Máy chủ đang gặp sự cố')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Mở dữ liệu trên máy' }));
    expect(useAuth.getState()).toMatchObject({
      status: 'authed',
      user: { id: 'u1', username: 'an' },
      serverError: false,
    });
    expect(screen.queryByText('Máy chủ đang gặp sự cố')).toBeNull();
  });

  it('without a cached account only "Thử lại" (nothing local belongs to anybody)', () => {
    useAuth.setState({ status: 'guest', serverError: true });
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Mở dữ liệu trên máy' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(check).toHaveBeenCalled();
  });
});

describe('session expired during use', () => {
  it('says so on the login screen — and that unsynced changes are kept', () => {
    useAuth.setState({ status: 'authed', user: { id: 'u1', username: 'an' } });
    render(<App />);
    act(() => useAuth.getState().expire()); // a 401 from sync
    expect(screen.getByRole('status').textContent).toBe(
      'Phiên đăng nhập hết hạn — thay đổi chưa đồng bộ vẫn còn, đăng nhập lại để gửi lên.',
    );
  });

  it('a first visit (never logged in) shows no such line', () => {
    useAuth.setState({ status: 'guest' });
    render(<App />);
    expect(screen.queryByText(/Phiên đăng nhập hết hạn/)).toBeNull();
  });
});
