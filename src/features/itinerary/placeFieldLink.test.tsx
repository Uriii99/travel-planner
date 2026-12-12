// @vitest-environment jsdom
/**
 * Issue #2 in the activity form: pasting a Google Maps link that only NAMES the place
 * (maps.app.goo.gl → `?q=<name, address>`, no coordinates) never ends in "Link này không
 * có tọa độ": located → filled in; unsure → suggestions; nothing → an honest "not
 * found" with "Chọn trên bản đồ" or a search by the name (issue #59).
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
  reversePlace: vi.fn(async () => ({ name: 'x', lat: 0, lng: 0, address: 'Reverse lookup' })),
}));
// The pick-map: one button standing in for a click on the map.
vi.mock('../map/PickMap', () => ({
  default: ({ onPick }: { onPick: (lat: number, lng: number) => void }) => (
    <button type="button" onClick={() => onPick(11.93712, 108.45921)}>
      điểm trên bản đồ
    </button>
  ),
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
const mapsHref = () => screen.getByTitle(/^Xem trên Google Maps/).getAttribute('href');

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
    resolveReturns({
      url: RESOLVED,
      query: 'Win Villa Coffee',
      address: '5 Khe Sanh, Đà Lạt',
      candidates: [roy],
    });
    render(<Field />);
    await paste(SHORT);
    // issue #59: never "the link only has a name" when it has a full address
    expect(
      screen.getByText(
        'Chưa chắc vị trí của “Win Villa Coffee, 5 Khe Sanh, Đà Lạt” — chọn đúng địa điểm, hoặc ghim trên bản đồ:',
      ),
    ).toBeDefined();
    expect(screen.queryByText(/chỉ có tên/)).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Không có ở trên — ghim trên bản đồ' }),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /ROY Villa/ }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe(
      'ROY Villa - Coffee',
    );
    expect(mapsHref()).toBe(SHORT);
  });

  it('nothing found → "Tìm theo tên" searches the name; the pick still keeps the link', async () => {
    resolveReturns({ url: RESOLVED, query: 'Win Villa Coffee', candidates: [] });
    render(<Field />);
    await paste(SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Tìm theo tên “Win Villa Coffee”' }));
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

describe('<PlaceField> a link whose address cannot be located (issue #59)', () => {
  const MEEK_SHORT = 'https://maps.app.goo.gl/oj9cisHu3PSobzmt5';
  const MEEK = 'https://maps.google.com?q=Meek+Home,+44+Khe+Sanh&ftid=0x1:0x2';
  const ADDRESS = '44 Khe Sanh, Xuân Hương - Đà Lạt, Lâm Đồng';

  it('says so honestly — no unrelated suggestions, no automatic name search', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    const { searchPlaces } = await import('../../lib/geo');
    vi.mocked(searchPlaces).mockClear();
    render(<Field />);
    await paste(MEEK_SHORT);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(
      screen.getByText(`Không tìm được vị trí của “Meek Home, ${ADDRESS}” từ link.`, {
        exact: false,
      }),
    ).toBeDefined();
    expect(searchPlaces).not.toHaveBeenCalled(); // nothing unrelated is fetched or shown
    expect(screen.queryByRole('button', { name: /Win Villa Coffee/ })).toBeNull();
  });

  it('"Ghim trên bản đồ" → the pin keeps the link’s name, address and URL', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10); // the lazy map
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10); // a reverse lookup must not overwrite it
    });
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Meek Home');
    expect(
      screen.getByText(`${ADDRESS} · 11.93712, 108.45921 · từ link Google Maps`),
    ).toBeDefined();
    expect(mapsHref()).toBe(MEEK_SHORT);
    // Same rule as the card's "Google Maps (vị trí gốc)" (PR #96 review).
    expect(screen.getByText('Đã ghim tay — link Google Maps vẫn mở vị trí gốc.')).toBeDefined();
    expect(screen.getByTitle('Xem trên Google Maps (vị trí gốc)')).toBeDefined();
  });

  it('from the suggestions too: "Không có ở trên — ghim trên bản đồ"', async () => {
    const street: Place = { name: 'Khe Sanh', lat: 11.9365, lng: 108.4586, mapsUrl: MEEK_SHORT };
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [street] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Không có ở trên — ghim trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Meek Home');
    expect(mapsHref()).toBe(MEEK_SHORT);
  });

  it('nudging the pin moves only the point — an edited name stays (PR #60 review)', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    fireEvent.change(screen.getByLabelText('Tên địa điểm'), {
      target: { value: 'Homestay của Lan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' })); // nudge
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Homestay của Lan');
    expect(mapsHref()).toBe(MEEK_SHORT);
  });

  it('the same link pasted again after "Đổi địa điểm" pins afresh (PR #60 review)', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    fireEvent.change(screen.getByLabelText('Tên địa điểm'), { target: { value: 'Sửa tên' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    vi.restoreAllMocks(); // a Response body reads once: answer the second paste afresh
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    await paste(MEEK_SHORT); // the same link again
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Meek Home');
    expect(screen.queryByRole('searchbox', { name: 'Tìm địa điểm' })).toBeNull(); // change UI closed
  });

  it('the general map button after a paste is a plain pick — never the link’s name/URL (PR #60 review)', async () => {
    const street: Place = { name: 'Khe Sanh', lat: 11.9365, lng: 108.4586, mapsUrl: MEEK_SHORT };
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [street] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Chọn trên bản đồ' })); // the general one
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' })); // somewhere else
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Hoạt động');
    expect(screen.queryByText(/từ link Google Maps/)).toBeNull();
  });

  it('a pin from "Không có ở trên — ghim" leaves no stale search behind (PR #60 review)', async () => {
    const street: Place = { name: 'Khe Sanh', lat: 11.9365, lng: 108.4586, mapsUrl: MEEK_SHORT };
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [street] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Không có ở trên — ghim trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(mapsHref()).toBe(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Tìm địa điểm' }).value).toBe(
      '',
    );
    expect(screen.queryByRole('button', { name: /ghim trên bản đồ/ })).toBeNull();
  });

  it('"Tìm theo tên" results still offer pinning the link on the map (PR #60 review)', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Tìm theo tên “Meek Home”' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Không có ở trên — ghim trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Meek Home');
    expect(mapsHref()).toBe(MEEK_SHORT);
  });

  it('a late reverse lookup from an earlier plain click never replaces the link’s address (PR #60 review)', async () => {
    const { reversePlace } = await import('../../lib/geo');
    vi.mocked(reversePlace).mockImplementationOnce(
      () =>
        new Promise((r) =>
          setTimeout(() => r({ name: 'x', lat: 0, lng: 0, address: 'Reverse lookup' }), 500),
        ),
    );
    render(<Field />);
    fireEvent.click(screen.getByRole('button', { name: 'Chọn trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' })); // plain pin P
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' })); // same point P
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600); // the old reverse lookup comes back now
    });
    expect(
      screen.getByText(`${ADDRESS} · 11.93712, 108.45921 · từ link Google Maps`),
    ).toBeDefined();
    expect(screen.queryByText(/Reverse lookup/)).toBeNull();
  });

  it('"Ghim" then closing the map without pinning gives the link up (PR #60 review)', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn bản đồ' })); // no pin
    fireEvent.click(screen.getByRole('button', { name: 'Chọn trên bản đồ' })); // later, another spot
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Hoạt động');
    expect(screen.queryByText(/từ link Google Maps/)).toBeNull();
  });

  it('a pinned link survives closing and reopening the map: a later click still nudges it', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn bản đồ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chọn trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Meek Home');
    expect(mapsHref()).toBe(MEEK_SHORT);
  });

  it('Photon down: "try again" — and pinning the link still works (PR #60 review)', async () => {
    resolveReturns({
      url: MEEK,
      query: 'Meek Home',
      address: ADDRESS,
      candidates: [],
      partial: true,
    });
    render(<Field />);
    await paste(MEEK_SHORT);
    expect(screen.getByText(/dịch vụ bản đồ đang chậm, thử lại sau ít phút/)).toBeDefined();
    expect(screen.queryByText(/Không tìm được vị trí/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Meek Home');
    expect(mapsHref()).toBe(MEEK_SHORT);
  });

  it('Photon slow: "Thử lại" reads the same link again (PR #60 review)', async () => {
    resolveReturns({
      url: MEEK,
      query: 'Meek Home',
      address: ADDRESS,
      candidates: [],
      partial: true,
    });
    render(<Field />);
    await paste(MEEK_SHORT);
    vi.restoreAllMocks(); // a Response body reads once
    resolveReturns({ url: MEEK, place: { name: 'Meek Home', lat: 11.9371, lng: 108.4592 } });
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Meek Home');
    expect(screen.queryByText(/dịch vụ bản đồ đang chậm/)).toBeNull();
  });

  it('Photon partly answered with suggestions: says the best match may be missing (PR #60 review)', async () => {
    const street: Place = { name: 'Khe Sanh', lat: 11.9365, lng: 108.4586 };
    resolveReturns({
      url: MEEK,
      query: 'Meek Home',
      address: ADDRESS,
      candidates: [street],
      partial: true,
    });
    render(<Field />);
    await paste(MEEK_SHORT);
    expect(screen.getByText(/có thể còn thiếu gợi ý .*Chưa chắc vị trí của/)).toBeDefined();
    expect(screen.getByRole('button', { name: /Khe Sanh/ })).toBeDefined();
  });

  it('no "Thử lại" when the link was answered in full', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  });

  it('a 1-character link name: no "Tìm theo tên" that could not search — pinning stays (PR #60 review)', async () => {
    resolveReturns({ url: MEEK, query: 'A', address: '12 Lê Lợi, Huế', candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    expect(screen.queryByRole('button', { name: /Tìm theo tên/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ghim “A” trên bản đồ' })).toBeDefined();
  });

  it('"Đổi địa điểm" then a map click is a NEW place — not the old link again (PR #60 review)', async () => {
    resolveReturns({ url: MEEK, query: 'Meek Home', address: ADDRESS, candidates: [] });
    render(<Field />);
    await paste(MEEK_SHORT);
    fireEvent.click(screen.getByRole('button', { name: 'Ghim “Meek Home” trên bản đồ' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    fireEvent.click(screen.getByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByLabelText<HTMLInputElement>('Tên địa điểm').value).toBe('Hoạt động');
    expect(mapsHref()).not.toBe(MEEK_SHORT);
  });
});
