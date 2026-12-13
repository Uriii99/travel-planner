// @vitest-environment jsdom
/** Fix #23 layer 1: the "Có bản mới" bar driven by useRegisterSW (mocked virtual module). */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadPage } from '../lib/reload';
import { useSync } from '../store/sync';
import { useToast } from '../store/toast';
import { Z } from '../lib/z';
import { UpdatePrompt } from './UpdatePrompt';

const sw = vi.hoisted(() => ({
  initialNeedRefresh: false,
  updateServiceWorker: vi.fn(async () => {}),
  setNeedRefresh: null as null | ((v: boolean) => void),
  registration: { update: vi.fn(async () => {}) },
}));

vi.mock('../lib/reload', () => ({ reloadPage: vi.fn() }));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options?: {
    onRegisteredSW?: (url: string, r: typeof sw.registration) => void;
  }) => {
    const [needRefresh, setNeedRefresh] = useState(sw.initialNeedRefresh);
    const [offlineReady, setOfflineReady] = useState(false);
    sw.setNeedRefresh = setNeedRefresh;
    // Like vite-plugin-pwa: the registration callback fires once the worker is registered.
    useEffect(() => options?.onRegisteredSW?.('/sw.js', sw.registration), []); // eslint-disable-line react-hooks/exhaustive-deps
    return {
      needRefresh: [needRefresh, setNeedRefresh],
      offlineReady: [offlineReady, setOfflineReady],
      updateServiceWorker: sw.updateServiceWorker,
    };
  },
}));

beforeEach(() => {
  sw.initialNeedRefresh = false;
  sw.updateServiceWorker.mockClear();
  sw.registration.update.mockClear();
  vi.mocked(reloadPage).mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('<UpdatePrompt>', () => {
  it('shows nothing until a new version is waiting (first install stays silent)', () => {
    render(<UpdatePrompt />);
    expect(screen.queryByText('Có bản mới.')).toBeNull();
    act(() => {
      sw.setNeedRefresh!(true); // vite-plugin-pwa: onNeedRefresh
    });
    const bar = screen.getByRole('status', { name: 'Có bản mới' });
    expect(bar.style.zIndex).toBe(String(Z.updatePrompt));
    expect(screen.getByText('Có bản mới.')).toBeDefined();
  });

  it('"Tải lại" activates the waiting worker (SKIP_WAITING + reload)', () => {
    sw.initialNeedRefresh = true;
    render(<UpdatePrompt />);
    const reload = screen.getByRole('button', { name: 'Tải lại' });
    fireEvent.click(reload);
    expect(sw.updateServiceWorker).toHaveBeenCalledWith(true);
    expect(reload.getAttribute('aria-busy')).toBe('true'); // no double tap
  });

  it('"Tải lại" still reloads after 5 s if the new worker never takes control', () => {
    vi.useFakeTimers();
    sw.initialNeedRefresh = true;
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(reloadPage).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it('checks for a new version every 30 min, once per page even if registered twice', async () => {
    vi.useFakeTimers();
    // The timer is per page (module state): load a fresh copy like a new page.
    vi.resetModules();
    const { UpdatePrompt: Fresh } = await import('./UpdatePrompt');
    render(
      <>
        <Fresh />
        <Fresh />
      </>,
    );
    act(() => {
      vi.advanceTimersByTime(30 * 60 * 1000);
    });
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
  });

  // Issue #41: a PWA resumed from the background never navigates and its timer slept.
  it('checks when the app comes back to the foreground or online — at most every 5 min', async () => {
    vi.useFakeTimers();
    // Listeners from earlier fresh modules stay on document/window and hold the OLD
    // registration object: a new one here counts only this page's checks.
    sw.registration = { update: vi.fn(async () => {}) };
    vi.resetModules();
    const { UpdatePrompt: Fresh } = await import('./UpdatePrompt');
    render(<Fresh />);
    const visible = () => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    // Right after registration (a navigation already checked): no extra request.
    act(visible);
    expect(sw.registration.update).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(5 * 60 * 1000));
    act(visible);
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
    // Back online a minute later: within the gap, skipped.
    act(() => {
      vi.advanceTimersByTime(60 * 1000);
      window.dispatchEvent(new Event('online'));
    });
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(5 * 60 * 1000);
      window.dispatchEvent(new Event('online'));
    });
    expect(sw.registration.update).toHaveBeenCalledTimes(2);
  });

  it('"Để sau" hides the bar without activating anything', () => {
    sw.initialNeedRefresh = true;
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Có bản mới.')).toBeNull();
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });
});

describe('<UpdatePrompt> when another tab already switched the worker', () => {
  const setController = (controller: unknown) =>
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { controller },
      configurable: true,
    });
  afterEach(() => {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true });
    useSync.setState({ mustUpdate: false });
  });

  it('"Cập nhật" reloads this page instead of saying the new build could not load', async () => {
    useSync.setState({ mustUpdate: true });
    setController({ id: 'old' });
    render(<UpdatePrompt />);
    setController({ id: 'new' });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
    await vi.waitFor(() => expect(vi.mocked(reloadPage)).toHaveBeenCalled());
    expect(screen.queryByText(/Chưa tải được bản mới/)).toBeNull();
  });
});

describe('<UpdatePrompt> when the server refuses this build (#74)', () => {
  afterEach(() => useSync.setState({ mustUpdate: false }));

  it('shows an amber bar with no "Để sau", and "Cập nhật" checks for a new worker', async () => {
    useSync.setState({ mustUpdate: true });
    render(<UpdatePrompt />);
    const bar = screen.getByRole('status', { name: 'Cần cập nhật để đồng bộ' });
    expect(bar.className).toContain('bg-amber-50');
    expect(screen.getByText('Dữ liệu trên máy vẫn giữ, chưa gửi đi.')).toBeDefined();
    expect(screen.queryByText('Để sau')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
    await vi.waitFor(() => expect(sw.registration.update).toHaveBeenCalled());
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });

  // Review PR #75: with a service worker, a reload without a newer one waiting loads the
  // same old build again — say so instead, and let the user try again.
  it('"Cập nhật" with no newer worker found does not reload; it says so and can be tapped again', async () => {
    useSync.setState({ mustUpdate: true });
    render(<UpdatePrompt />);
    const button = screen.getByRole('button', { name: 'Cập nhật' });
    fireEvent.click(button);
    await vi.waitFor(() => expect(screen.getByText(/Chưa tải được bản mới/)).toBeDefined());
    expect(reloadPage).not.toHaveBeenCalled();
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it('"Cập nhật" with no service worker at all reloads (nothing caches the old build)', async () => {
    const saved = sw.registration;
    sw.registration = undefined as unknown as typeof sw.registration;
    try {
      useSync.setState({ mustUpdate: true });
      render(<UpdatePrompt />);
      fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
      await vi.waitFor(() => expect(reloadPage).toHaveBeenCalled());
    } finally {
      sw.registration = saved;
    }
  });

  // Review PR #75: update() resolves while the new worker is still installing — reloading
  // then lands on the same old build and the bar comes back.
  it('"Cập nhật" waits for a new worker that is still installing, then activates it', async () => {
    const worker = Object.assign(new EventTarget(), { state: 'installing' });
    const reg: Record<string, unknown> = {};
    reg.update = vi.fn(async () => {
      reg.installing = worker;
    });
    const saved = sw.registration;
    sw.registration = reg as unknown as typeof sw.registration;
    try {
      useSync.setState({ mustUpdate: true });
      render(<UpdatePrompt />);
      fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));
      await vi.waitFor(() => expect(reg.update).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 0));
      expect(reloadPage).not.toHaveBeenCalled();
      expect(sw.updateServiceWorker).not.toHaveBeenCalled();
      worker.state = 'installed';
      reg.installing = null;
      reg.waiting = worker;
      worker.dispatchEvent(new Event('statechange'));
      await vi.waitFor(() => expect(sw.updateServiceWorker).toHaveBeenCalledWith(true));
      expect(reloadPage).not.toHaveBeenCalled();
    } finally {
      sw.registration = saved;
    }
  });
});

// Issue #102: while the bar is up, toasts at the bottom edge must know to lift above it.
describe('<UpdatePrompt> tells the toasts when its bar is on screen (#102)', () => {
  it('sets updateBar while the bar shows and clears it on "Để sau"', () => {
    sw.initialNeedRefresh = true;
    render(<UpdatePrompt />);
    expect(useToast.getState().updateBar).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(useToast.getState().updateBar).toBe(false);
  });

  it('on the trip screen the bar keeps a right margin clear of the speed-dial +', () => {
    window.history.pushState({}, '', '/trip/abc');
    try {
      sw.initialNeedRefresh = true;
      render(<UpdatePrompt />);
      expect(screen.getByRole('status', { name: 'Có bản mới' }).className).toContain(
        'right-[5.25rem]',
      );
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  it('on the trips list the bar keeps its full width', () => {
    sw.initialNeedRefresh = true;
    render(<UpdatePrompt />);
    expect(screen.getByRole('status', { name: 'Có bản mới' }).className).not.toContain(
      'right-[5.25rem]',
    );
  });
});

// Issue #101: a phone that opens offline and comes back online must be asked at once; a
// check that could not reach the server must not block the next one (retried once).
describe('<UpdatePrompt> when the first check could not reach the server (#101)', () => {
  const setOnline = (online: boolean) =>
    Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });
  const visible = () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const flush = () => act(async () => {});

  afterEach(() => setOnline(true));

  it('a check made while offline does not count: the first online event asks at once', async () => {
    vi.useFakeTimers();
    setOnline(false);
    sw.registration = { update: vi.fn(async () => {}) };
    vi.resetModules();
    const { UpdatePrompt: Fresh } = await import('./UpdatePrompt');
    render(<Fresh />);
    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
  });

  it('a check that fails to reach the server is retried once after 15 s', async () => {
    vi.useFakeTimers();
    sw.registration = {
      update: vi
        .fn<() => Promise<void>>()
        .mockRejectedValueOnce(new Error('network'))
        .mockResolvedValue(undefined),
    };
    vi.resetModules();
    const { UpdatePrompt: Fresh } = await import('./UpdatePrompt');
    render(<Fresh />);
    act(() => vi.advanceTimersByTime(5 * 60 * 1000));
    act(visible);
    await flush();
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(15_000));
    expect(sw.registration.update).toHaveBeenCalledTimes(2);
  });

  it('a retry that fails too is not retried again; the regular 30-min check still runs', async () => {
    vi.useFakeTimers();
    sw.registration = {
      update: vi.fn<() => Promise<void>>().mockRejectedValue(new Error('network')),
    };
    vi.resetModules();
    const { UpdatePrompt: Fresh } = await import('./UpdatePrompt');
    render(<Fresh />);
    act(() => vi.advanceTimersByTime(5 * 60 * 1000));
    act(visible);
    await flush();
    act(() => vi.advanceTimersByTime(15_000));
    await flush();
    expect(sw.registration.update).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(60_000));
    expect(sw.registration.update).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(30 * 60 * 1000));
    expect(sw.registration.update).toHaveBeenCalledTimes(3);
  });
});
