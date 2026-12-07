// @vitest-environment jsdom
/**
 * Issue #2 in the import preview (LinkCell — the table and the "Sửa dòng" sheet): a Maps
 * link that only names the place gets "Tìm vị trí" / "Lấy tọa độ"; unsure → choose among
 * suggestions right there; nothing → a pointer to the name search. Never a dead error.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ImportRow } from '../../lib/import/types';
import { LinkCell } from './PreviewTable';

const SHORT = 'https://maps.app.goo.gl/KJrQpAmNJKuUjdC29';
const LONG = 'https://maps.google.com/?q=Win+Villa+Coffee,+5+Khe+Sanh&ftid=0x1:0x2';

function Cell({ link, placeText }: { link: string; placeText?: string }) {
  const [row, setRow] = useState<ImportRow>({
    key: 'r1',
    title: 'Cà phê sáng',
    include: true,
    category: 'food',
    warnings: [],
    link,
    placeText,
  });
  return (
    <>
      <LinkCell row={row} onChange={(_k, patch) => setRow((r) => ({ ...r, ...patch }))} />
      <output data-testid="place">{row.place ? JSON.stringify(row.place) : ''}</output>
    </>
  );
}
const resolveReturns = (body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body));
const place = () => {
  const t = screen.getByTestId('place').textContent;
  return t ? (JSON.parse(t) as Record<string, unknown>) : null;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LinkCell — links without coordinates (issue #2)', () => {
  it('long ?q= link: "Tìm vị trí" → located → coordinates, sheet name kept, link kept', async () => {
    resolveReturns({
      url: LONG,
      query: 'Win Villa Coffee',
      place: { name: 'Win Villa Coffee', lat: 11.93801, lng: 108.45976 },
    });
    render(<Cell link={LONG} placeText="Win Villa (quán quen)" />);
    expect(screen.getByText(/link chưa có tọa độ/)).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Tìm vị trí' }));
    });
    expect(place()).toEqual({
      name: 'Win Villa (quán quen)',
      lat: 11.93801,
      lng: 108.45976,
      mapsUrl: LONG,
    });
  });

  it('short link, unsure → suggestions to pick from, right in the cell', async () => {
    resolveReturns({
      url: LONG,
      query: 'Win Villa Coffee',
      address: '5 Khe Sanh, Đà Lạt',
      candidates: [
        { name: 'ROY Villa - Coffee', lat: 11.94568, lng: 108.42901, address: 'Đà Lạt' },
      ],
    });
    render(<Cell link={SHORT} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Lấy tọa độ' }));
    });
    // issue #59: the address is named — never "the link only has a name"
    expect(
      screen.getByText(
        'Chưa chắc vị trí của “Win Villa Coffee, 5 Khe Sanh, Đà Lạt” — chọn đúng nơi:',
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /ROY Villa/ }));
    expect(place()).toMatchObject({ name: 'ROY Villa - Coffee', lat: 11.94568, mapsUrl: SHORT });
    expect(screen.queryByTestId('link-choices')).toBeNull();
  });

  it('Photon unanswered → our own "try again" message, not just "không lấy được" (PR #60 review)', async () => {
    resolveReturns({ url: LONG, query: 'Win Villa Coffee', candidates: [], partial: true });
    render(<Cell link={SHORT} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Lấy tọa độ' }));
    });
    expect(screen.getByText(/dịch vụ bản đồ đang chậm, thử lại sau ít phút/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Lấy tọa độ' })).toBeDefined(); // retry stays
    expect(place()).toBeNull();
  });

  it('Photon partly answered with suggestions: says the best match may be missing (PR #60 review)', async () => {
    resolveReturns({
      url: LONG,
      query: 'Win Villa Coffee',
      candidates: [{ name: 'ROY Villa - Coffee', lat: 11.94568, lng: 108.42901 }],
      partial: true,
    });
    render(<Cell link={SHORT} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Lấy tọa độ' }));
    });
    expect(screen.getByText(/có thể còn thiếu gợi ý/)).toBeDefined();
    expect(screen.getByRole('button', { name: /ROY Villa/ })).toBeDefined();
  });

  it('retry while Photon is slow: the earlier attempt’s message goes (PR #60 review)', async () => {
    resolveReturns({ url: LONG, query: 'Win Villa Coffee', candidates: [] });
    render(<Cell link={SHORT} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Lấy tọa độ' }));
    });
    expect(screen.getByText(/Không tìm được vị trí của/)).toBeDefined();
    vi.restoreAllMocks(); // a Response body reads once
    resolveReturns({ url: LONG, query: 'Win Villa Coffee', candidates: [], partial: true });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Lấy tọa độ' }));
    });
    expect(screen.getByText(/dịch vụ bản đồ đang chậm/)).toBeDefined();
    expect(screen.queryByText(/Không tìm được vị trí của/)).toBeNull();
  });

  it('nothing found → a pointer to the name search, not an error', async () => {
    resolveReturns({ url: LONG, query: 'Win Villa Coffee', candidates: [] });
    render(<Cell link={SHORT} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Lấy tọa độ' }));
    });
    expect(
      screen.getByText(
        /Không tìm được vị trí của “Win Villa Coffee” từ link .*dán lại link vào ô Địa điểm → Ghim trên bản/,
      ),
    ).toBeDefined();
    expect(screen.queryByText(/không lấy được/)).toBeNull();
    expect(place()).toBeNull();
  });
});
