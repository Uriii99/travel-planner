// @vitest-environment jsdom
/** Fix #23 layer 1: the "Có bản mới" bar driven by useRegisterSW (mocked virtual module). */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadPage } from '../lib/reload';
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

  it('checks for a new version once an hour, once per page even if registered twice', async () => {
    vi.useFakeTimers();
    // The hourly timer is per page (module state): load a fresh copy like a new page.
    vi.resetModules();
    const { UpdatePrompt: Fresh } = await import('./UpdatePrompt');
    render(
      <>
        <Fresh />
        <Fresh />
      </>,
    );
    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
  });

  it('"Để sau" hides the bar without activating anything', () => {
    sw.initialNeedRefresh = true;
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Có bản mới.')).toBeNull();
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });
});
