// @vitest-environment jsdom
/**
 * Issue #95: the pick map's pin is draggable only when a point is shown and onMove is
 * given; a drag reports the released point. The pin is a 44 px touch target then.
 */
import { cleanup, render, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PickMap from './PickMap';

const { markers, FakeMarker } = vi.hoisted(() => {
  type Handler = () => void;
  const markers: FakeMarker[] = [];
  class FakeMarker {
    el = document.createElement('div');
    draggable = false;
    ll: [number, number] = [0, 0];
    handlers: Record<string, Handler> = {};
    constructor() {
      markers.push(this);
    }
    on(event: string, fn: Handler) {
      this.handlers[event] = fn;
      return this;
    }
    getElement() {
      return this.el;
    }
    setDraggable(v: boolean) {
      this.draggable = v;
      return this;
    }
    setLngLat(ll: [number, number]) {
      this.ll = ll;
      return this;
    }
    getLngLat() {
      return { lng: this.ll[0], lat: this.ll[1] };
    }
    addTo() {
      return this;
    }
    remove() {}
  }
  return { markers, FakeMarker };
});
vi.mock('maplibre-gl', async (importOriginal) => ({
  ...(await importOriginal<typeof import('maplibre-gl')>()),
  Marker: FakeMarker,
}));
vi.mock('./maplibre', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./maplibre')>()),
  createMap: () => ({
    getCanvas: () => ({ style: {} }),
    on: (event: string, fn: (e: unknown) => void) => {
      if (event === 'click') mapClick.fn = fn;
    },
    remove: () => {},
  }),
  whenBasemapSettles: (_m: unknown, done: () => void) => done(),
}));

const mapClick = vi.hoisted(() => ({ fn: (() => {}) as (e: unknown) => void }));
const clickAt = (target: EventTarget) =>
  mapClick.fn({ lngLat: { wrap: () => ({ lat: 11.95, lng: 108.45 }) }, originalEvent: { target } });

afterEach(() => {
  cleanup();
  markers.length = 0;
});

const VALUE = { lat: 11.9, lng: 108.4 };

describe('PickMap pin (issue #95)', () => {
  it('TC-001: with onMove, the pin is draggable and a release reports the new point', async () => {
    const onMove = vi.fn();
    render(<PickMap value={VALUE} near={null} onPick={() => {}} onMove={onMove} />);
    await waitFor(() => expect(markers).toHaveLength(1));
    const m = markers[0]!;
    expect(m.draggable).toBe(true);
    expect(m.el.classList.contains('mk-wrap-drag')).toBe(true);
    expect(m.el.classList.contains('mk-wrap-static')).toBe(false);
    m.ll = [108.46123456789, 11.93812345678];
    m.handlers.dragend!();
    expect(onMove).toHaveBeenCalledWith(11.938123, 108.461235);
  });

  it('without onMove the pin stays static (no drag, pointer events off), as before', async () => {
    render(<PickMap value={VALUE} near={null} onPick={() => {}} />);
    await waitFor(() => expect(markers).toHaveLength(1));
    const m = markers[0]!;
    expect(m.draggable).toBe(false);
    expect(m.el.classList.contains('mk-wrap-static')).toBe(true);
    expect(m.el.classList.contains('mk-wrap-drag')).toBe(false);
  });

  it('a tap on the draggable pin is not a map click; a tap beside it still picks (PR #96 review)', async () => {
    const onPick = vi.fn();
    render(<PickMap value={VALUE} near={null} onPick={onPick} onMove={() => {}} />);
    await waitFor(() => expect(markers).toHaveLength(1));
    const inner = document.createElement('span');
    markers[0]!.el.append(inner);
    clickAt(inner);
    expect(onPick).not.toHaveBeenCalled();
    clickAt(document.createElement('canvas'));
    expect(onPick).toHaveBeenCalledWith(11.95, 108.45);
  });

  it('a new value that lands mid-drag does not snap the pin back (PR #96 review)', async () => {
    const { rerender } = render(
      <PickMap value={VALUE} near={null} onPick={() => {}} onMove={() => {}} />,
    );
    await waitFor(() => expect(markers).toHaveLength(1));
    const m = markers[0]!;
    m.handlers.dragstart!();
    m.ll = [108.5, 12];
    rerender(
      <PickMap
        value={{ lat: 11.95, lng: 108.45 }}
        near={null}
        onPick={() => {}}
        onMove={() => {}}
      />,
    );
    expect(m.ll).toEqual([108.5, 12]);
    m.handlers.dragend!();
    rerender(
      <PickMap value={{ lat: 12, lng: 108.5 }} near={null} onPick={() => {}} onMove={() => {}} />,
    );
    expect(m.ll).toEqual([108.5, 12]);
  });

  it('a drag cut short (pin made static or removed) does not freeze the pin (PR #96 review)', async () => {
    const { rerender } = render(
      <PickMap value={VALUE} near={null} onPick={() => {}} onMove={() => {}} />,
    );
    await waitFor(() => expect(markers).toHaveLength(1));
    markers[0]!.handlers.dragstart!(); // no dragend follows
    rerender(<PickMap value={{ lat: 11.95, lng: 108.45 }} near={null} onPick={() => {}} />);
    expect(markers[0]!.ll).toEqual([108.45, 11.95]);
    rerender(<PickMap value={null} near={null} onPick={() => {}} />);
    rerender(<PickMap value={VALUE} near={null} onPick={() => {}} onMove={() => {}} />);
    expect(markers.at(-1)!.ll).toEqual([108.4, 11.9]);
  });

  it('TC-004: the draggable pin is a 44 px touch target and the page does not scroll under it', () => {
    const css = readFileSync(join(import.meta.dirname, '..', '..', 'index.css'), 'utf8');
    const rule = css.match(/\.mk-wrap-drag\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/width:\s*44px/);
    expect(rule).toMatch(/height:\s*44px/);
    expect(rule).toMatch(/touch-action:\s*none/);
  });
});
