// @vitest-environment jsdom
/**
 * Issue #95: a place that exists keeps its name, address and link when its point is moved
 * (by a drag or a map click); a new point keeps the old behaviour (fallback name + reverse
 * lookup). The map is replaced by buttons that stand for a click and a drag.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reversePlace } from '../../lib/geo';
import type { Place } from '../../types/trip';
import { PlaceField } from './PlaceField';

vi.mock('../../lib/geo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/geo')>()),
  searchPlaces: vi.fn(async () => []),
  reversePlace: vi.fn(async () => ({ name: 'x', lat: 0, lng: 0, address: 'Reverse lookup' })),
}));
// The pick-map: "điểm trên bản đồ" is a click, "kéo ghim" is a drag of the pin.
vi.mock('../map/PickMap', () => ({
  default: ({
    onPick,
    onMove,
  }: {
    onPick: (lat: number, lng: number) => void;
    onMove?: (lat: number, lng: number) => void;
  }) => (
    <>
      <button type="button" onClick={() => onPick(11.93712, 108.45921)}>
        điểm trên bản đồ
      </button>
      <button type="button" onClick={() => onMove?.(11.938, 108.46)}>
        kéo ghim
      </button>
    </>
  ),
}));

const SAVED: Place = {
  name: 'Win Villa Coffee',
  lat: 11.93801,
  lng: 108.45976,
  address: 'Khe Sanh, Đà Lạt',
  mapsUrl: 'https://maps.google.com/?q=Win+Villa+Coffee&ftid=0x1:0x2',
};
const PICKED: Place = { name: 'Quán cà phê', lat: 11.9, lng: 108.4, address: 'Khe Sanh, Đà Lạt' };

let calls: (Place | null)[] = [];

function Field({ initial, title = 'Hoạt động' }: { initial: Place | null; title?: string }) {
  const [value, setValue] = useState<Place | null>(initial);
  return (
    <PlaceField
      value={value}
      onChange={(p) => {
        calls.push(p);
        setValue(p);
      }}
      fallbackName={title}
      near={null}
    />
  );
}
const openMap = () => fireEvent.click(screen.getByRole('button', { name: 'Chọn trên bản đồ' }));
const last = () => calls.at(-1)!;

beforeEach(() => {
  calls = [];
  vi.mocked(reversePlace).mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('moving the pin of a place that exists (issue #95)', () => {
  it('TC-001: a drag moves the saved point to where the pin is released', async () => {
    render(<Field initial={SAVED} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(last()).toMatchObject({ lat: 11.938, lng: 108.46 });
  });

  it('TC-002: a drag keeps the name, address and link (mapsUrl)', async () => {
    render(<Field initial={SAVED} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(last()).toEqual({ ...SAVED, lat: 11.938, lng: 108.46, pin: 'moved' });
  });

  it('TC-005: a plain "Chọn trên bản đồ" click near a saved link place keeps name, address and link', async () => {
    render(<Field initial={SAVED} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(last()).toEqual({ ...SAVED, lat: 11.93712, lng: 108.45921, pin: 'moved' });
  });

  it('TC-006: a place picked from the search, moved by a click: its address is not replaced', async () => {
    render(<Field initial={PICKED} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(last()).toEqual({ ...PICKED, lat: 11.93712, lng: 108.45921, pin: 'moved' });
    expect(reversePlace).not.toHaveBeenCalled();
  });

  it('TC-007: no place yet, a click makes a new point named after the activity, with a reverse lookup', async () => {
    render(<Field initial={null} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    expect(calls[0]).toEqual({ name: 'Hoạt động', lat: 11.93712, lng: 108.45921, pin: 'click' });
    await waitFor(() => expect(last()).toMatchObject({ address: 'Reverse lookup' }));
    expect(reversePlace).toHaveBeenCalledTimes(1);
  });

  it('TC-008: a reverse lookup still pending when the pin is moved never overwrites the moved place', async () => {
    let answer: (v: Place | null) => void = () => {};
    vi.mocked(reversePlace).mockImplementationOnce(
      () => new Promise<Place | null>((resolve) => (answer = resolve)),
    );
    vi.mocked(reversePlace).mockImplementationOnce(async () => ({
      name: 'x',
      lat: 11.938,
      lng: 108.46,
      address: 'Địa chỉ điểm mới',
    }));
    render(<Field initial={null} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    expect(last()).toMatchObject({ name: 'Hoạt động', lat: 11.938, lng: 108.46 });
    answer({ name: 'x', lat: 11.93712, lng: 108.45921, address: 'Reverse lookup' });
    await waitFor(() => expect(last()).toMatchObject({ address: 'Địa chỉ điểm mới' }));
    expect(last()).toMatchObject({ lat: 11.938, lng: 108.46 });
    expect(calls.some((p) => p?.address === 'Reverse lookup')).toBe(false);
  });
});

describe('moving a point that is only an earlier click (PR #96 review)', () => {
  it('stays a click when the title is typed after it (not judged by the name)', async () => {
    const { rerender } = render(<Field initial={null} title="Hoạt động" />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    await waitFor(() => expect(last()).toMatchObject({ address: 'Reverse lookup' }));
    rerender(<Field initial={null} title="Ăn trưa" />);
    vi.mocked(reversePlace).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'kéo ghim' }));
    expect(last()).toEqual({ name: 'Hoạt động', lat: 11.938, lng: 108.46, pin: 'click' });
    await waitFor(() => expect(reversePlace).toHaveBeenCalledTimes(1));
  });

  it('a searched place whose name equals the title keeps its address when moved', async () => {
    render(<Field initial={PICKED} title={PICKED.name} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    expect(last()).toEqual({ ...PICKED, lat: 11.938, lng: 108.46, pin: 'moved' });
    expect(reversePlace).not.toHaveBeenCalled();
  });

  it('no drag while "Đổi địa điểm" is open: the old place is not touched', async () => {
    render(<Field initial={SAVED} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    expect(calls).toHaveLength(0);
  });

  it('a saved click place, reopened, still gets a fresh address when moved', async () => {
    render(
      <Field
        initial={{ name: 'Ăn trưa', lat: 10.77, lng: 106.7, address: 'Phường X', pin: 'click' }}
      />,
    );
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    expect(last()).toEqual({ name: 'Ăn trưa', lat: 11.938, lng: 108.46, pin: 'click' });
    await waitFor(() => expect(last()).toMatchObject({ address: 'Reverse lookup' }));
  });

  it('a second click before the first lookup answers still gets the address of the new point', async () => {
    vi.mocked(reversePlace).mockImplementationOnce(() => new Promise<Place | null>(() => {}));
    render(<Field initial={null} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    await waitFor(() => expect(last()).toMatchObject({ address: 'Reverse lookup' }));
    expect(last()).toMatchObject({ name: 'Hoạt động', lat: 11.938, lng: 108.46 });
    expect(reversePlace).toHaveBeenCalledTimes(2);
  });

  it('a click-made place moved elsewhere drops the old address and looks up the new one', async () => {
    vi.mocked(reversePlace).mockImplementationOnce(async () => ({
      name: 'x',
      lat: 11.93712,
      lng: 108.45921,
      address: 'Quận 1',
    }));
    render(<Field initial={null} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    await waitFor(() => expect(last()).toMatchObject({ address: 'Quận 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'kéo ghim' }));
    expect(last()).toEqual({ name: 'Hoạt động', lat: 11.938, lng: 108.46, pin: 'click' });
    await waitFor(() => expect(last()).toMatchObject({ address: 'Reverse lookup' }));
    expect(
      await screen.findByText(
        'Kéo ghim hoặc bấm vào bản đồ để chỉnh vị trí — địa chỉ cập nhật theo điểm mới.',
      ),
    ).toBeTruthy();
  });
});

describe('a moved pin of a link place (PR #96, option c)', () => {
  const NOTE = 'Đã dời ghim — link Google Maps vẫn mở vị trí gốc.';

  it('keeps the link and says it still opens the original spot', async () => {
    render(<Field initial={SAVED} />);
    expect(screen.queryByText(NOTE)).toBeNull();
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    expect(last()).toMatchObject({ mapsUrl: SAVED.mapsUrl });
    expect(await screen.findByText(NOTE)).toBeTruthy();
  });

  it('a link pinned by hand (pin "click") moved again: link kept, no "original spot" note', async () => {
    render(<Field initial={{ ...SAVED, pin: 'click' }} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    expect(last()).toEqual({ ...SAVED, lat: 11.938, lng: 108.46, pin: 'click' });
    expect(reversePlace).not.toHaveBeenCalled();
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('the note is saved with the place: it is there again when the form reopens', () => {
    render(<Field initial={{ ...SAVED, pin: 'moved' }} />);
    expect(screen.getByText(NOTE)).toBeTruthy();
  });

  it('a searched place moved: the card says its address may not match', async () => {
    render(<Field initial={PICKED} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'kéo ghim' }));
    expect(
      await screen.findByText('Đã dời ghim — địa chỉ có thể không khớp vị trí mới.'),
    ).toBeTruthy();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});

describe('"Đổi địa điểm" with the pick map (PR #96 review)', () => {
  it('the hint says a click places a new point (no drag, nothing kept)', async () => {
    render(<Field initial={PICKED} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    openMap();
    expect(await screen.findByText('Bấm vào bản đồ để đặt điểm mới.')).toBeTruthy();
  });

  it('a click there is a new place named after the activity, not the old searched name', async () => {
    render(<Field initial={PICKED} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    expect(calls[0]).toEqual({ name: 'Hoạt động', lat: 11.93712, lng: 108.45921, pin: 'click' });
  });

  it('a click there closes "Đổi địa điểm": the new pin can be dragged again', async () => {
    render(<Field initial={PICKED} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi địa điểm' }));
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    expect(screen.getByRole('button', { name: 'Đổi địa điểm' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'kéo ghim' }));
    expect(last()).toMatchObject({ lat: 11.938, lng: 108.46 });
  });

  it('a click place keeps its edited name when moved', async () => {
    const mine: Place = { name: 'Chỗ hẹn', lat: 10.77, lng: 106.7, pin: 'click' };
    render(<Field initial={mine} />);
    openMap();
    fireEvent.click(await screen.findByRole('button', { name: 'điểm trên bản đồ' }));
    expect(calls[0]).toEqual({ ...mine, lat: 11.93712, lng: 108.45921 });
  });
});

describe('hint under the picker (issue #95)', () => {
  it('says the pin can be dragged, and that name and address stay, when a place exists', async () => {
    render(<Field initial={SAVED} />);
    openMap();
    expect(
      await screen.findByText(
        'Kéo ghim hoặc bấm vào bản đồ để chỉnh vị trí — tên và địa chỉ giữ nguyên.',
      ),
    ).toBeTruthy();
  });

  it('keeps the old text when there is no place yet', async () => {
    render(<Field initial={null} />);
    openMap();
    expect(await screen.findByText('Bấm vào bản đồ để đặt điểm.')).toBeTruthy();
  });
});
