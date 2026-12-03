// @vitest-environment jsdom
/**
 * Issue #2 in the activity form: pasting a Google Maps link that only NAMES the place
 * (maps.app.goo.gl → `?q=<name, address>`, no coordinates) never ends in "Link này không
 * có tọa độ": located → filled in; unsure → suggestions; nothing → search by the name.
 * Whatever is chosen keeps the pasted link (Google Maps / Chỉ đường open that place).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../../types/trip';
import { PlaceField } from './PlaceField';

const SHORT = 'https://maps.app.goo.gl/KJrQpAmNJKuUjdC29';
const RESOLVED = 'https://maps.google.com/?q=Win+Villa+Coffee,+5+Khe+Sanh&ftid=0x1:0x2';
const BY_NAME: Place = {
  name: 'Win Villa Coffee',
  lat: 11.93801,
  lng: 108.45976,
  address: 'Khe Sanh, Đà Lạt',
};
vi.mock('../../lib/geo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/geo')>()),
  searchPlaces: vi.fn(async () => [BY_NAME]),
}));

function Field() {
  const [value, setValue] = useState<Place | null>(null);
  return <PlaceField value={value} onChange={setValue} fallbackName="Hoạt động" near={null} />;
}
const resolveReturns = (body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body));
const paste = async (text: string) => {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm địa điểm' }), {
    target: { value: text },
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400); // debounce + mocked network
  });
};
const mapsHref = () => screen.getByTitle('Xem trên Google Maps').getAttribute('href');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('<PlaceField> pasting a link without coordinates (issue #2)', () => {
  it('located with confidence → filled in at once, link kept', async () => {
    resolveReturns({ url: RESOLVED, query: 'Win Villa Coffee', place: BY_NAME });
    render(<Field />);
    await paste(SHORT);
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Win Villa Coffee');
    expect(mapsHref()).toBe(SHORT);
    expect(screen.queryByText(/không có tọa độ/)).toBeNull();
  });

  it('unsure → suggestions in the usual dropdown; the pick keeps the link', async () => {
    const roy: Place = {
      name: 'ROY Villa - Coffee',
      lat: 11.94568,
      lng: 108.42901,
      mapsUrl: SHORT,
    };
    resolveReturns({ url: RESOLVED, query: 'Win Villa Coffee', candidates: [roy] });
    render(<Field />);
    await paste(SHORT);
    expect(
      screen.getByText('Link chỉ có tên “Win Villa Coffee” — chọn đúng địa điểm:'),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /ROY Villa/ }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe(
      'ROY Villa - Coffee',
    );
    expect(mapsHref()).toBe(SHORT);
  });

  it('nothing found → the box switches to the name and searches; the pick still keeps the link', async () => {
    resolveReturns({ url: RESOLVED, query: 'Win Villa Coffee', candidates: [] });
    render(<Field />);
    await paste(SHORT);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400); // the name search
    });
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Tìm địa điểm' }).value).toBe(
      'Win Villa Coffee',
    );
    expect(screen.getByText(/Tìm theo tên trong link/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Win Villa Coffee/ }));
    expect(mapsHref()).toBe(SHORT); // searchPlaces' result had no mapsUrl: the link is attached
  });

  it('refining the name keeps the link; searching something else drops it (review PR #31)', async () => {
    resolveReturns({ url: RESOLVED, query: 'Win Villa Coffee', candidates: [] });
    render(<Field />);
    await paste(SHORT);
    await paste('Win Villa Coffee Đà Lạt'); // still that place → link kept
    expect(screen.getByText(/vẫn giữ link/)).toBeDefined();
    await paste('Hồ Xuân Hương'); // another place entirely
    expect(screen.queryByText(/vẫn giữ link/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Win Villa Coffee/ })); // the mocked result
    // Chosen by a search that is no longer about the link: no wrong Google Maps target.
    expect(mapsHref()).not.toBe(SHORT);
  });
});
