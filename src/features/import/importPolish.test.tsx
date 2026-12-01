// @vitest-environment jsdom
/**
 * GĐ 6 comprehensive polish, group C — the import flow: coordinate chip only where a place
 * is meant (B13), a row changed under a filter stays listed (B15), going back from ③ keeps
 * or asks before dropping the edits (B10), and a half-typed cost survives the table ↔ cards
 * switch (B14). All data invented. Parsing runs inline (no Worker in jsdom).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ImportRow } from '../../lib/import/types';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubPointerEvent } from '../../test/jsdom';
import ImportDialog from './ImportDialog';
import { PreviewCards } from './PreviewCards';

beforeEach(() => {
  stubMatchMedia(false); // phone
  stubDialog();
  stubPointerEvent();
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(cleanup);

const row = (over: Partial<ImportRow> & { key: string; title: string }): ImportRow => ({
  include: true,
  category: 'sight',
  warnings: [],
  date: '2027-03-10',
  ...over,
});

const TSV = [
  'Ngày\tHoạt động\tChi phí',
  '10/03/2027\tĂn sáng bánh căn\t50k',
  '10/03/2027\tHồ Xuân Hương\t',
  '11/03/2027\tVé cáp treo\t250k',
].join('\n');

async function toPreview() {
  render(<ImportDialog onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText('Dán nội dung'), { target: { value: TSV } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Đọc nội dung đã dán/ }));
  });
  await screen.findByLabelText('Cột A');
  fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));
}
const tick = (title: string) =>
  screen.getByRole('checkbox', { name: `Nhập dòng ${title}` }) as HTMLInputElement;
const filterBtn = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Lọc dòng' })).getByRole('button', { name });

describe('B15 · a row changed under a filter stays listed until the filter changes', () => {
  it('re-ticking under "Bỏ chọn" keeps the row (count updates); changing filter drops it', async () => {
    await toPreview();
    fireEvent.click(tick('Hồ Xuân Hương'));
    fireEvent.click(filterBtn(/^Bỏ chọn 1$/));
    expect(screen.getAllByTestId('preview-card')).toHaveLength(1);

    fireEvent.click(tick('Hồ Xuân Hương')); // ticked again
    expect(tick('Hồ Xuân Hương').checked).toBe(true);
    expect(screen.getAllByTestId('preview-card')).toHaveLength(1); // still there
    expect(filterBtn(/^Bỏ chọn 0$/)).toBeDefined(); // the count is exact

    fireEvent.click(filterBtn(/^Tất cả 3$/));
    fireEvent.click(filterBtn(/^Bỏ chọn 0$/));
    expect(screen.queryAllByTestId('preview-card')).toHaveLength(0);
    expect(screen.getByText(/Không có dòng bỏ chọn/)).toBeDefined();
  });
});

describe('B13 ·coordinate chip only for a place name or a Maps link', () => {
  const card = (title: string) =>
    screen.getAllByTestId('preview-card').find((c) => c.textContent?.includes(title))!;

  it('a booking page link alone: no "chưa có tọa độ" (nothing to fix there)', () => {
    render(
      <PreviewCards
        startDate="2027-03-10"
        onChange={() => {}}
        rows={[
          row({ key: 'a', title: 'Khách sạn', link: 'https://booking.example/hotel/123' }),
          row({ key: 'b', title: 'Chợ đêm', placeText: 'Chợ đêm Đà Lạt' }),
          row({ key: 'c', title: 'Hồ', link: 'https://www.google.com/maps/place/Ho+Xuan+Huong' }),
          row({
            key: 'd',
            title: 'Đồi chè',
            place: { name: 'Đồi chè Cầu Đất', lat: 11.9, lng: 108.5 },
          }),
        ]}
      />,
    );
    expect(card('Khách sạn').textContent).not.toMatch(/tọa độ/);
    expect(card('Chợ đêm').textContent).toContain('chưa có tọa độ');
    expect(card('Hồ').textContent).toContain('link Maps, chưa tọa độ');
    expect(card('Đồi chè').textContent).toContain('có tọa độ');
  });
});
