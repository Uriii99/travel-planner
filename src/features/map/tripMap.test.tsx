// @vitest-environment jsdom
/**
 * Review UI-3: TripMap redraw/colour bugs. MapLibre needs WebGL, so both the library and
 * our thin wrapper are replaced by recording fakes — the component logic stays real.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity } from '../../types/trip';
import { dayColorHex } from '../itinerary/dayColors';
import TripMap from './TripMap';

type Handler = () => void;
const fake = vi.hoisted(() => ({
  markers: [] as { lngLat: [number, number]; removed: boolean }[],
  handlers: {} as Record<string, Handler[]>,
  layers: [] as { paint: Record<string, unknown> }[],
  paint: [] as unknown[],
  settleNow: true,
}));

vi.mock('maplibre-gl', () => {
  class Marker {
    rec = { lngLat: [0, 0] as [number, number], removed: false };
    el: HTMLElement;
    constructor({ element }: { element: HTMLElement }) {
      this.el = element;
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
});
