// @vitest-environment jsdom
/**
 * S3 "Quay lại sau lâu thì về trang phù hợp": the pure decision table, then the hook in
 * App (start-up read-before-write, coming back from the background, dialog = stay).
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayInVietnam } from './dates';
import { FRESH_START_AFTER_MS, freshStartPath, LAST_ACTIVE_KEY } from './freshStart';
import { matchRoute } from './router';
import { useFreshStart } from './useFreshStart';
import { storageKey } from './userKey';
import { useTrips } from '../store/trips';
import type { Trip } from '../types/trip';

const H = 60 * 60 * 1000;
const now = new Date();
const today = todayInVietnam(now);
const during = (id: string) => ({ id, startDate: addDays(today, -1), endDate: addDays(today, 1) });
const upcoming = (id: string) => ({
  id,
  startDate: addDays(today, 10),
  endDate: addDays(today, 12),
});
const past = (id: string) => ({ id, startDate: addDays(today, -20), endDate: addDays(today, -18) });
const ago = (ms: number) => now.getTime() - ms;

describe('freshStartPath (pure)', () => {
  const onTrip = (id: string) => matchRoute(`/trip/${id}`);
  it.each([
    ['no last-active record', null, onTrip('a'), [during('d')], null],
    ['within 12 h', ago(11 * H), onTrip('a'), [during('d')], null],
    ['exactly 12 h', ago(FRESH_START_AFTER_MS), onTrip('a'), [during('d')], null],
    [
      '13 h + one trip in progress → that trip',
      ago(13 * H),
      onTrip('a'),
      [during('d'), past('a')],
      '/trip/d',
    ],
    ['13 h, already on the trip in progress → stay', ago(13 * H), onTrip('d'), [during('d')], null],
    [
      '13 h + several in progress → list',
      ago(13 * H),
      onTrip('a'),
      [during('d'), during('e')],
      '/',
    ],
    ['13 h + none in progress → list', ago(13 * H), onTrip('a'), [upcoming('a'), past('b')], '/'],
    ['13 h but on the list already → stay', ago(13 * H), matchRoute('/'), [during('d')], null],
    ['13 h on an unknown page → stay', ago(13 * H), matchRoute('/x/y'), [during('d')], null],
  ] as const)('%s', (_name, last, route, trips, expected) => {
    expect(freshStartPath(last, now, route, trips)).toBe(expected);
  });
});

function Harness({ active }: { active: boolean }) {
  useFreshStart(active);
  return null;
}
const key = () => storageKey(LAST_ACTIVE_KEY);
const setVisibility = (v: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: v });
  document.dispatchEvent(new Event('visibilitychange'));
};
const asTrip = (t: { id: string; startDate: string; endDate: string }) =>
  ({
    ...t,
    name: t.id,
    days: [],
    bookings: [],
    expenses: [],
    checklist: [],
    version: 1,
  }) as unknown as Trip;

describe('useFreshStart (hook in App)', () => {
  beforeEach(() => {
    localStorage.clear();
    history.replaceState(null, '', '/trip/old');
    useTrips.setState({ trips: [asTrip(past('old')), asTrip(during('now'))], hydrated: true });
  });
  afterEach(() => {
    cleanup();
    setVisibility('visible');
  });

  it('start-up after 13 h: reads the OLD record first, goes to the trip in progress, then records', () => {
    localStorage.setItem(key(), String(Date.now() - 13 * H));
    render(<Harness active />);
    expect(location.pathname).toBe('/trip/now');
    expect(Date.now() - Number(localStorage.getItem(key()))).toBeLessThan(5000); // rewritten
  });

  it('not active (logged out / not hydrated): does nothing', () => {
    localStorage.setItem(key(), String(Date.now() - 13 * H));
    render(<Harness active={false} />);
    expect(location.pathname).toBe('/trip/old');
  });

  it('PWA back from the background after 13 h → moves; with a dialog open → stays', () => {
    render(<Harness active />); // fresh start-up: nothing to do
    expect(location.pathname).toBe('/trip/old');

    act(() => setVisibility('hidden')); // app left: records the time
    expect(Number(localStorage.getItem(key()))).toBeGreaterThan(0);

    // A dialog (a draft) open when coming back after 13 h: never navigate away.
    localStorage.setItem(key(), String(Date.now() - 13 * H));
    const dlg = document.createElement('dialog');
    dlg.setAttribute('open', '');
    document.body.append(dlg);
    act(() => setVisibility('visible'));
    expect(location.pathname).toBe('/trip/old');
    dlg.remove();

    // Same absence without a dialog → the trip in progress.
    act(() => setVisibility('hidden'));
    localStorage.setItem(key(), String(Date.now() - 13 * H));
    act(() => setVisibility('visible'));
    expect(location.pathname).toBe('/trip/now');
  });

  it('half-typed text outside a dialog (Chuẩn bị add bar) → stays (review PR #29)', () => {
    render(<Harness active />);
    const input = document.createElement('input');
    document.body.append(input);
    input.value = 'Kem chống nắng';
    input.focus();
    localStorage.setItem(key(), String(Date.now() - 13 * H));
    act(() => setVisibility('visible'));
    expect(location.pathname).toBe('/trip/old');

    // An empty focused field is no draft: the fresh start goes ahead.
    input.value = '';
    localStorage.setItem(key(), String(Date.now() - 13 * H));
    act(() => setVisibility('visible'));
    expect(location.pathname).toBe('/trip/now');
    input.remove();
  });

  it('back after 2 h → stays where it was', () => {
    render(<Harness active />);
    localStorage.setItem(key(), String(Date.now() - 2 * H));
    act(() => setVisibility('visible'));
    expect(location.pathname).toBe('/trip/old');
  });
});
