// @vitest-environment jsdom
/**
 * Review UI-3: TripMap redraw/colour bugs. MapLibre needs WebGL, so both the library and
 * our thin wrapper are replaced by recording fakes — the component logic stays real.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity } from '../../types/trip';
import { dayColorHex } from '../itinerary/dayColors';
import TripMap from './TripMap';

type Handler = (e?: unknown) => void;
const fake = vi.hoisted(() => ({
  markers: [] as {
    lngLat: [number, number];
    removed: boolean;
    offset?: [number, number];
    cls?: string;
  }[],
  handlers: {} as Record<string, Handler[]>,
  layers: [] as { paint: Record<string, unknown> }[],
  paint: [] as unknown[],
  settleNow: true,
}));

vi.mock('maplibre-gl', () => {
  class Marker {
    rec: {
      lngLat: [number, number];
      removed: boolean;
      offset?: [number, number];
      cls?: string;
    } = { lngLat: [0, 0], removed: false };
    el: HTMLElement;
    constructor({ element, offset }: { element: HTMLElement; offset?: [number, number] }) {
      this.el = element;
      this.rec.offset = offset;
      this.rec.cls = element.className;
      fake.markers.push(this.rec);
    }
    setLngLat(ll: [number, number]) {
      this.rec.lngLat = ll;
      return this;
    }
    getLngLat() {
      return this.rec.lngLat;
    }
    addTo() {
      return this;
    }
    getElement() {
      return this.el;
    }
    remove() {
      this.rec.removed = true;
    }
  }
  class Popup {
    setLngLat() {
      return this;
    }
    setDOMContent() {
      return this;
    }
    addTo() {
      return this;
    }
    el = document.createElement('div');
    getElement() {
      return this.el;
    }
    remove() {}
  }
  class LngLatBounds {
    extend() {
      return this;
    }
  }
  return { Marker, Popup, LngLatBounds };
});

vi.mock('./maplibre', () => {
  const createMap = (container: HTMLElement) => {
    let layer = false;
    return {
      on: (ev: string, fn: Handler) => void (fake.handlers[ev] ??= []).push(fn),
      addSource: () => {},
      addLayer: (l: { paint: Record<string, unknown> }) => {
        layer = true;
        fake.layers.push(l);
      },
      getLayer: () => layer,
      isStyleLoaded: () => false,
      getSource: () => undefined,
      setPaintProperty: (_id: string, _k: string, v: unknown) => void fake.paint.push(v),
      getContainer: () => container,
      remove: () => {},
      resize: () => {},
      jumpTo: () => {},
      fitBounds: () => {},
      easeTo: () => {},
    };
  };
  return {
    VN_VIEW: { center: [109, 15.5], zoom: 4.2 },
    createMap,
    // Settling through the error branch hands the map over BEFORE the style's load.
    whenBasemapSettles: (_m: unknown, fn: Handler) => {
      if (fake.settleNow) fn();
    },
    markerElement: () => document.createElement('div'),
    setMarkerSelected: () => {},
  };
});

const stop = (lat: number, lng: number): Activity => ({
  id: 'a1',
  title: 'Eo Gió',
  category: 'sight',
  status: 'planned',
  place: { name: 'Eo Gió', lat, lng },
});

const props = { dayId: 'd1', selectedId: null, selectTick: 0, onSelect: () => {} };

beforeEach(() => {
  fake.markers.length = 0;
  fake.layers.length = 0;
  fake.paint.length = 0;
  fake.handlers = {};
  fake.settleNow = true;
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
    unobserve() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

describe('TripMap (review UI-3)', () => {
  it('moving a place (same title/times) redraws its marker at the new spot', () => {
    const { rerender } = render(<TripMap {...props} dayIndex={0} activities={[stop(21, 105.8)]} />);
    expect(fake.markers.at(-1)!.lngLat).toEqual([105.8, 21]);
    rerender(<TripMap {...props} dayIndex={0} activities={[stop(16.46, 107.6)]} />);
    const live = fake.markers.filter((m) => !m.removed);
    expect(live).toHaveLength(1);
    expect(live[0]!.lngLat).toEqual([107.6, 16.46]);
  });

  it('shows a visible basemap status until the style loads, then removes it', () => {
    render(<TripMap {...props} dayIndex={0} activities={[stop(21, 105.8)]} />);
    expect(screen.getByRole('status').textContent).toMatch(/Đang tải nền bản đồ/);
    act(() => {
      for (const fn of fake.handlers.load ?? []) fn();
    });
    expect(screen.queryByText(/Đang tải nền bản đồ/)).toBeNull();
  });

  it('an error after the basemap loaded (e.g. a sprite while panning offline) does not show "failed"', () => {
    render(<TripMap {...props} dayIndex={0} activities={[stop(21, 105.8)]} />);
    act(() => {
      for (const fn of fake.handlers.load ?? []) fn();
    });
    act(() => {
      for (const fn of fake.handlers.error ?? []) fn({ error: new Error('sprite') });
    });
    expect(screen.queryByText(/Không tải được nền bản đồ/)).toBeNull();
  });

  it('a sprite or glyph error after the style parsed, before "load", does not show "failed" (PR #96 review)', () => {
    render(<TripMap {...props} dayIndex={0} activities={[stop(21, 105.8)]} />);
    act(() => {
      for (const fn of fake.handlers['style.load'] ?? []) fn();
      for (const fn of fake.handlers.error ?? []) fn({ error: new Error('sprite') });
    });
    expect(screen.queryByText(/Không tải được nền bản đồ/)).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/Đang tải nền bản đồ/);
  });

  it('the style document failing (error before it parsed) still shows "failed"', () => {
    render(<TripMap {...props} dayIndex={0} activities={[stop(21, 105.8)]} />);
    act(() => {
      for (const fn of fake.handlers.error ?? []) fn({ error: new Error('style') });
    });
    expect(screen.getByText(/Không tải được nền bản đồ/)).toBeTruthy();
  });

  it('a route layer added after an early hand-over takes the CURRENT day colour', () => {
    // Style error hands the map over first; the style then loads late on day 3.
    render(<TripMap {...props} dayIndex={2} activities={[stop(21, 105.8)]} />);
    expect(fake.layers).toHaveLength(0);
    for (const fn of fake.handlers.load ?? []) fn();
    expect(fake.layers[0]!.paint['line-color']).toBe(dayColorHex(2));
    expect(dayColorHex(2)).not.toBe(dayColorHex(0));
  });

  it('the region label matches the map button (stops to visit) and names the drawn skipped ones', () => {
    const acts: Activity[] = [
      { ...stop(21, 105.8), id: 'a' },
      { ...stop(21.1, 105.9), id: 'b' },
      { ...stop(21.2, 106), id: 'c', status: 'skipped' },
      { id: 'd', title: 'Chưa có chỗ', category: 'sight', status: 'planned' },
    ];
    const { getByRole } = render(<TripMap {...props} dayIndex={0} activities={acts} />);
    expect(fake.markers.filter((m) => !m.removed)).toHaveLength(3);
    expect(getByRole('region').getAttribute('aria-label')).toBe(
      'Bản đồ ngày 1: 2/3 điểm có tọa độ, 1 điểm bỏ qua',
    );
  });

  it('co-located stops fan out: non-zero symmetric offsets, a centre dot at the exact spot', () => {
    const acts: Activity[] = [
      { ...stop(21, 105.8), id: 'a' },
      { ...stop(21, 105.8), id: 'b' }, // same hotel as a — the overlap this fixes
      { ...stop(22, 106.8), id: 'c' },
    ];
    render(<TripMap {...props} dayIndex={0} activities={acts} />);
    const live = fake.markers.filter((m) => !m.removed && !m.cls?.includes('mk-center'));
    const dots = fake.markers.filter((m) => !m.removed && m.cls?.includes('mk-center'));
    expect(live).toHaveLength(3);
    expect(dots).toHaveLength(1);
    expect(dots[0]!.lngLat).toEqual([105.8, 21]);
    const byLng = new Map(live.map((m) => [`${m.lngLat[0]},${m.lngLat[1]}`, m]));
    // the pair at the shared spot: both displaced, opposite directions, ≥ 32 px apart
    const pair = live.filter((m) => m.lngLat[0] === 105.8);
    expect(pair).toHaveLength(2);
    const [p1, p2] = pair as [(typeof pair)[0], (typeof pair)[0]];
    expect(p1.offset![0] + p2.offset![0]).toBe(0);
    expect(p1.offset![1] + p2.offset![1]).toBe(0);
    const dist = Math.hypot(p1.offset![0] - p2.offset![0], p1.offset![1] - p2.offset![1]);
    expect(dist).toBeGreaterThanOrEqual(31);
    // the lone stop stays exactly on its coordinates
    expect(byLng.get('106.8,22')!.offset).toEqual([0, 0]);
  });

  it('a day with no shared coordinates draws no centre dots at all', () => {
    const acts: Activity[] = [
      { ...stop(21, 105.8), id: 'a' },
      { ...stop(22, 106.8), id: 'b' },
    ];
    render(<TripMap {...props} dayIndex={0} activities={acts} />);
    expect(fake.markers.filter((m) => m.cls?.includes('mk-center'))).toHaveLength(0);
    for (const m of fake.markers.filter((m) => !m.removed)) expect(m.offset).toEqual([0, 0]);
  });
});
