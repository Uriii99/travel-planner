// @vitest-environment jsdom
/**
 * Booking markers on the day map (decision 3, mockup booking-timeline.html): only bookings
 * with a place, one square marker per booking (hotel in + out = one), a lucide icon inside,
 * keyboard-reachable, off the activity route, and a popup with "Sửa đặt chỗ".
 * MapLibre is replaced by recording fakes (same approach as tripMap.test). Data invented.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity, Booking } from '../../types/trip';
import { bookingEventsOn } from '../bookings/bookingTimeline';
import TripMap from './TripMap';

type Handler = () => void;
type Rec = {
  lngLat: [number, number];
  removed: boolean;
  el: HTMLElement;
  offset?: [number, number];
};
const fake = vi.hoisted(() => ({
  markers: [] as Rec[],
  popups: [] as HTMLElement[],
  route: [] as unknown[],
}));

vi.mock('maplibre-gl', () => {
  class Marker {
    rec: Rec;
    constructor({ element, offset }: { element: HTMLElement; offset?: [number, number] }) {
      this.rec = { lngLat: [0, 0], removed: false, el: element, offset };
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
      return this.rec.el;
    }
    remove() {
      this.rec.removed = true;
    }
  }
  class Popup {
    setLngLat() {
      return this;
    }
    setDOMContent(el: HTMLElement) {
      fake.popups.push(el);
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

vi.mock('./maplibre', async () => {
  // The real element builders (plain DOM); only the map itself is faked.
  const markerElement = (label: number | null) => {
    const el = document.createElement('div');
    el.className = 'mk-wrap';
    el.textContent = String(label);
    return el;
  };
  const bookingMarkerElement = (ariaLabel: string, icon?: SVGElement) => {
    const outer = document.createElement('div');
    outer.className = 'mk-wrap';
    outer.setAttribute('role', 'button');
    outer.tabIndex = 0;
    outer.setAttribute('aria-label', ariaLabel);
    const inner = document.createElement('div');
    inner.className = 'mk-booking';
    if (icon) inner.append(icon);
    outer.append(inner);
    return outer;
  };
  return {
    VN_VIEW: { center: [109, 15.5], zoom: 4.2 },
    createMap: (container: HTMLElement) => ({
      on: () => {},
      addSource: () => {},
      addLayer: () => {},
      getLayer: () => false,
      getSource: () => ({ setData: (d: unknown) => void fake.route.push(d) }),
      setPaintProperty: () => {},
      getContainer: () => container,
      remove: () => {},
      resize: () => {},
      jumpTo: () => {},
      fitBounds: () => {},
      easeTo: () => {},
    }),
    whenBasemapSettles: (_m: unknown, fn: Handler) => fn(),
    markerElement,
    bookingMarkerElement,
    setMarkerSelected: () => {},
  };
});

const place = (name: string, lat: number, lng: number) => ({ name, lat, lng });
const acts: Activity[] = [
  {
    id: 'a',
    title: 'Chợ Lớn',
    category: 'shopping',
    status: 'planned',
    place: place('Chợ', 13.77, 109.22),
  },
  {
    id: 'b',
    title: 'Hải sản',
    category: 'food',
    status: 'planned',
    place: place('Bờ kè', 13.76, 109.23),
  },
];
const bookings: Booking[] = [
  {
    id: 'h1',
    type: 'hotel',
    title: 'Mường Thanh',
    start: '2026-12-08T07:00', // same-day stay: check-in AND check-out rows, one marker
    end: '2026-12-08T11:00',
    place: place('Mường Thanh', 13.75, 109.21),
  },
  {
    id: 'f2',
    type: 'flight',
    title: 'VN1397',
    start: '2026-12-08T13:00',
    place: place('Sân bay Phù Cát', 13.95, 109.04),
  },
  { id: 'bus', type: 'bus', title: 'Xe đón', start: '2026-12-08T11:00' }, // no place: no marker
];
const events = bookingEventsOn(bookings, '2026-12-08');
const props = { dayId: 'd4', dayIndex: 3, selectTick: 0, onSelect: () => {} };

beforeEach(() => {
  fake.markers.length = 0;
  fake.popups.length = 0;
  fake.route.length = 0;
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
    unobserve() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

const bookingMarkers = () =>
  fake.markers.filter((m) => !m.removed && m.el.querySelector('.mk-booking'));

describe('booking markers on the day map', () => {
  it('one square marker per placed booking, with icon and a spoken name', () => {
    const { getByRole } = render(
      <TripMap {...props} activities={acts} bookings={events} selectedId={null} />,
    );
    const bms = bookingMarkers();
    expect(bms).toHaveLength(2); // hotel once (in + out), flight; the bus has no place
    expect(bms.map((m) => m.lngLat)).toEqual([
      [109.21, 13.75],
      [109.04, 13.95],
    ]);
    const hotel = bms[0]!.el;
    expect(hotel.getAttribute('role')).toBe('button');
    expect(hotel.tabIndex).toBe(0);
    expect(hotel.getAttribute('aria-label')).toBe(
      'Đặt chỗ — Nhận phòng 07:00, Trả phòng 11:00: Mường Thanh',
    );
    // a lucide svg is cloned into the square (the shape + icon are the cue, not colour)
    expect(hotel.querySelector('.mk-booking svg')).not.toBeNull();
    expect(getByRole('region').getAttribute('aria-label')).toBe(
      'Bản đồ ngày 4: 2/2 điểm có tọa độ, 2 đặt chỗ',
    );
  });

  it('the dashed route joins only the activities, never the bookings', () => {
    render(<TripMap {...props} activities={acts} bookings={events} selectedId={null} />);
    const last = fake.route.at(-1) as { geometry: { coordinates: number[][] } };
    expect(last.geometry.coordinates).toEqual([
      [109.22, 13.77],
      [109.23, 13.76],
    ]);
  });

  it('click selects it; its popup offers "Sửa đặt chỗ" which opens the booking', () => {
    const onSelect = vi.fn();
    const onOpenBooking = vi.fn();
    const { rerender } = render(
      <TripMap
        {...props}
        onSelect={onSelect}
        onOpenBooking={onOpenBooking}
        activities={acts}
        bookings={events}
        selectedId={null}
      />,
    );
    const plane = bookingMarkers()[1]!.el;
    plane.click();
    expect(onSelect).toHaveBeenCalledWith('bk-f2');
    plane.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(onSelect).toHaveBeenCalledTimes(2);
    rerender(
      <TripMap
        {...props}
        onSelect={onSelect}
        onOpenBooking={onOpenBooking}
        activities={acts}
        bookings={events}
        selectedId="bk-f2"
        selectTick={1}
      />,
    );
    const popup = fake.popups.at(-1)!;
    expect(popup.textContent).toContain('Đặt chỗ · Máy bay 13:00');
    expect(popup.textContent).toContain('VN1397');
    const edit = [...popup.querySelectorAll('button')].find(
      (b) => b.textContent === 'Sửa đặt chỗ',
    )!;
    edit.click();
    expect(onOpenBooking).toHaveBeenCalledWith('f2');
  });

  it('a booking at the same spot as an activity fans out with it — neither hides the other', () => {
    const hotelStop: Activity = {
      id: 'swim',
      title: 'Hồ bơi khách sạn',
      category: 'stay',
      status: 'planned',
      place: place('Mường Thanh', 13.75, 109.21), // exactly the hotel booking's place
    };
    render(<TripMap {...props} activities={[hotelStop]} bookings={events} selectedId={null} />);
    const live = fake.markers.filter(
      (m) => !m.removed && m.lngLat[0] === 109.21 && !m.el.className.includes('mk-center'),
    );
    expect(live).toHaveLength(2);
    const [x, y] = live.map((m) => m.offset!) as [[number, number], [number, number]];
    expect(x).not.toEqual([0, 0]);
    expect(x[0] + y[0]).toBe(0);
    expect(x[1] + y[1]).toBe(0);
  });

  it('changing a booking’s type redraws its marker (icon, label, popup)', () => {
    const { rerender } = render(
      <TripMap {...props} activities={acts} bookings={events} selectedId={null} />,
    );
    expect(bookingMarkers()[1]!.el.getAttribute('aria-label')).toContain('Máy bay');
    const asTrain = bookingEventsOn(
      bookings.map((b) => (b.id === 'f2' ? { ...b, type: 'train' as const } : b)),
      '2026-12-08',
    );
    rerender(<TripMap {...props} activities={acts} bookings={asTrain} selectedId={null} />);
    expect(bookingMarkers()[1]!.el.getAttribute('aria-label')).toContain('Tàu');
  });
});
