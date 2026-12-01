// @vitest-environment jsdom
/**
 * Issue #4: once a place is chosen, no stray empty search box below it — the box comes
 * back after ✕ or "Đổi địa điểm". Covers the autocomplete flow (type → results → pick).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../../types/trip';
import { PlaceField } from './PlaceField';

const KY_CO: Place = { name: 'Kỳ Co', lat: 13.78, lng: 109.26, address: 'Nhơn Lý, Quy Nhơn' };
vi.mock('../../lib/geo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/geo')>()),
  searchPlaces: vi.fn(async () => [KY_CO]),
}));

function Field({ initial }: { initial: Place | null }) {
  const [value, setValue] = useState<Place | null>(initial);
  return <PlaceField value={value} onChange={setValue} fallbackName="Hoạt động" near={null} />;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const search = () => screen.queryByRole('searchbox', { name: 'Tìm địa điểm' });

async function typeAndPick(text: string) {
  fireEvent.change(search()!, { target: { value: text } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400); // debounce + mocked search
  });
  fireEvent.click(screen.getByRole('button', { name: /Kỳ Co/ }));
}

describe('<PlaceField> (#4)', () => {
  it('no place yet: the search box is there', () => {
    render(<Field initial={null} />);
    expect(search()).not.toBeNull();
  });

  it('autocomplete → pick: the card shows and the empty search box is gone', async () => {
    render(<Field initial={null} />);
    await typeAndPick('ky co');
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Kỳ Co');
    expect(search()).toBeNull();
  });

  it('"Đổi địa điểm" brings the box back with the keyboard in it; "Thôi" hides it again', () => {
    render(<Field initial={KY_CO} />);
    expect(search()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    expect(document.activeElement).toBe(search());
    fireEvent.click(screen.getByRole('button', { name: /Thôi, giữ/ }));
    expect(search()).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Kỳ Co');
  });

  it('changing to another place via the box hides it again', async () => {
    render(<Field initial={{ ...KY_CO, name: 'Eo Gió' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    await typeAndPick('ky co');
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Kỳ Co');
    expect(search()).toBeNull();
  });

  it('pasting a Google Maps link while changing also hides the box again', async () => {
    render(<Field initial={KY_CO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    fireEvent.change(search()!, {
      target: { value: 'https://www.google.com/maps/@13.7765,109.2236,15z' },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(search()).toBeNull();
    expect(screen.getByText(/13\.77650, 109\.22360/)).toBeDefined();
  });

  it('✕ removes the place and the search box is back', () => {
    render(<Field initial={KY_CO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa địa điểm' }));
    expect(screen.queryByLabelText('Tên địa điểm')).toBeNull();
    expect(search()).not.toBeNull();
  });
});
