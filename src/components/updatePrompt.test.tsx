// @vitest-environment jsdom
/** Fix #23 layer 1: the "Có bản mới" bar driven by useRegisterSW (mocked virtual module). */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Z } from '../lib/z';
import { UpdatePrompt } from './UpdatePrompt';

const sw = vi.hoisted(() => ({
  initialNeedRefresh: false,
  updateServiceWorker: vi.fn(async () => {}),
  setNeedRefresh: null as null | ((v: boolean) => void),
}));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => {
    const [needRefresh, setNeedRefresh] = useState(sw.initialNeedRefresh);
    const [offlineReady, setOfflineReady] = useState(false);
    sw.setNeedRefresh = setNeedRefresh;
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
});
afterEach(cleanup);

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

  it('"Để sau" hides the bar without activating anything', () => {
    sw.initialNeedRefresh = true;
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Có bản mới.')).toBeNull();
    expect(sw.updateServiceWorker).not.toHaveBeenCalled();
  });
});
