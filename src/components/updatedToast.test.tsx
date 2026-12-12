// @vitest-environment jsdom
/** After "Tải lại" lands on a new release, the app confirms it with a toast. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { SEEN_VERSION_KEY } from '../lib/updatedNote';
import { useAuth } from '../store/auth';
import { useToast } from '../store/toast';
import { useTrips } from '../store/trips';
import { stubMatchMedia } from '../test/jsdom';

vi.mock('../lib/version', async (orig) => ({
  ...(await orig<typeof import('../lib/version')>()),
  APP_VERSION: 'v0.9.2',
}));
// Authed renders start sync / the trips list — both reach for IndexedDB, absent in jsdom.
vi.mock('../store/sync', async (orig) => ({
  ...(await orig<typeof import('../store/sync')>()),
  startSync: () => {},
}));
vi.mock('../store/templates', async (orig) => ({
  ...(await orig<typeof import('../store/templates')>()),
  loadTemplates: async () => {},
}));

beforeEach(() => {
  stubMatchMedia(false);
  localStorage.clear();
  useToast.setState({ toast: null });
  useAuth.setState({
    status: 'authed',
    user: { id: 'u1', username: 'an' },
    serverError: false,
    unreachable: false,
    expired: false,
    check: async () => {},
  });
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(cleanup);

describe('updated toast', () => {
  it('names the new release once the app opens on it', () => {
    localStorage.setItem(SEEN_VERSION_KEY, 'v0.9.1');
    render(<App />);
    expect(screen.getByText('Đã cập nhật lên v0.9.2')).toBeDefined();
  });

  it('stays quiet on the first run on this device', () => {
    render(<App />);
    expect(screen.queryByText(/Đã cập nhật/)).toBeNull();
    expect(localStorage.getItem(SEEN_VERSION_KEY)).toBe('v0.9.2');
  });
});
