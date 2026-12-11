// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MyLocationButton } from './MyLocationButton';
import { locateOnce } from './myLocation';
import { useToast } from '../../store/toast';

type Geo = {
  getCurrentPosition: ReturnType<typeof vi.fn>;
};
const CODES = { PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };

function stubGeo(impl: (ok: (p: unknown) => void, err: (e: unknown) => void) => void): Geo {
  const geo: Geo = {
    getCurrentPosition: vi.fn((ok, err) => impl(ok, err)),
  };
  Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
  return geo;
}
const fail = (code: number) => (_ok: unknown, err: (e: unknown) => void) =>
  err({ code, ...CODES, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });

beforeEach(() => {
  useToast.setState({ toast: null });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
});

describe('locateOnce', () => {
  it('resolves with lng, lat and accuracy of one fix', async () => {
    stubGeo((ok) => ok({ coords: { longitude: 107.5, latitude: 16.46, accuracy: 25 } }));
    await expect(locateOnce()).resolves.toEqual({ lng: 107.5, lat: 16.46, accuracy: 25 });
  });

  it.each([
    ['PERMISSION_DENIED', 'denied'],
    ['TIMEOUT', 'timeout'],
    ['POSITION_UNAVAILABLE', 'unavailable'],
  ] as const)('maps %s to "%s"', async (name, expected) => {
    stubGeo(fail(CODES[name]));
    await expect(locateOnce()).rejects.toBe(expected);
  });

  it('is "unavailable" when the browser has no location service', async () => {
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
    await expect(locateOnce()).rejects.toBe('unavailable');
  });

  it('asks for a single fix with a timeout and no continuous watch', async () => {
    const geo = stubGeo((ok) => ok({ coords: { longitude: 1, latitude: 2, accuracy: 3 } }));
    await locateOnce();
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(geo.getCurrentPosition.mock.calls[0]![2]).toMatchObject({ timeout: 10_000 });
  });
});

describe('MyLocationButton', () => {
  it('does not ask for the position when it only renders (no auto-prompt)', () => {
    const geo = stubGeo(() => {});
    render(<MyLocationButton map={null} basemapReady />);
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('shows a toast with browser-settings guidance when permission is denied', async () => {
    stubGeo(fail(CODES.PERMISSION_DENIED));
    const map = {} as never;
    render(<MyLocationButton map={map} basemapReady />);
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    await waitFor(() => expect(useToast.getState().toast?.message).toMatch(/cài đặt trình duyệt/));
  });

  it('keeps the current view and says so on timeout', async () => {
    stubGeo(fail(CODES.TIMEOUT));
    render(<MyLocationButton map={{} as never} basemapReady />);
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    await waitFor(() =>
      expect(useToast.getState().toast?.message).toMatch(/Giữ nguyên khung bản đồ/),
    );
  });

  it('basemap not loaded: centres on the position and says why no dot, never blames the device (review phase-9)', async () => {
    stubGeo((ok) => ok({ coords: { longitude: 107.5, latitude: 16.46, accuracy: 25 } }));
    const easeTo = vi.fn();
    const map = { isStyleLoaded: () => false, easeTo, getZoom: () => 12 } as never;
    render(<MyLocationButton map={map} basemapReady={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    await waitFor(() =>
      expect(useToast.getState().toast?.message).toMatch(/chưa vẽ được chấm vị trí/),
    );
    expect(easeTo).toHaveBeenCalledWith({ center: [107.5, 16.46], zoom: 15 });
  });

  it('basemap loaded but tiles in flight (isStyleLoaded false): the dot is still drawn (review phase-9)', async () => {
    stubGeo((ok) => ok({ coords: { longitude: 107.5, latitude: 16.46, accuracy: 25 } }));
    const addSource = vi.fn();
    const map = {
      isStyleLoaded: () => false,
      getSource: () => undefined,
      addSource,
      addLayer: vi.fn(),
      easeTo: vi.fn(),
      getZoom: () => 12,
    } as never;
    render(<MyLocationButton map={map} basemapReady />);
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    await waitFor(() => expect(addSource).toHaveBeenCalled());
    expect(useToast.getState().toast).toBeNull();
  });

  it('a fix that arrives after the map is gone does nothing (review phase-9)', async () => {
    let answer: (p: unknown) => void = () => {};
    stubGeo((ok) => {
      answer = ok;
    });
    const easeTo = vi.fn();
    const view = render(
      <MyLocationButton map={{ easeTo, getZoom: () => 12 } as never} basemapReady={false} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    view.unmount();
    answer({ coords: { longitude: 107.5, latitude: 16.46, accuracy: 25 } });
    await new Promise((r) => setTimeout(r, 0));
    expect(easeTo).not.toHaveBeenCalled();
    expect(useToast.getState().toast).toBeNull();
  });

  it('a coarse fix (km-wide ring) is not zoomed to street level (review phase-9)', async () => {
    stubGeo((ok) => ok({ coords: { longitude: 107.5, latitude: 16.46, accuracy: 3000 } }));
    const easeTo = vi.fn();
    render(<MyLocationButton map={{ easeTo, getZoom: () => 12 } as never} basemapReady={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    await waitFor(() => expect(easeTo).toHaveBeenCalled());
    const zoom = (easeTo.mock.calls[0]![0] as { zoom: number }).zoom;
    // 3 km ring at ~100 px radius: around zoom 11, never 15.
    expect(zoom).toBeGreaterThan(10);
    expect(zoom).toBeLessThan(12);
  });

  it('keeps keyboard focus while locating: busy is aria-disabled, not disabled (review phase-9)', async () => {
    let answer: (p: unknown) => void = () => {};
    const geo = stubGeo((ok) => {
      answer = ok;
    });
    render(
      <MyLocationButton
        map={{ easeTo: vi.fn(), getZoom: () => 12 } as never}
        basemapReady={false}
      />,
    );
    const button = screen.getByRole('button', { name: 'Vị trí của tôi' });
    button.focus();
    fireEvent.click(button);
    const busy = screen.getByRole('button', { name: 'Đang lấy vị trí' });
    expect((busy as HTMLButtonElement).disabled).toBe(false);
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(busy);
    fireEvent.click(busy); // a second press while busy asks nothing more
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
    answer({ coords: { longitude: 107.5, latitude: 16.46, accuracy: 25 } });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Vị trí của tôi' })).toBeTruthy(),
    );
  });
});
