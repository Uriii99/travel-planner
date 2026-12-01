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
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubPointerEvent } from '../../test/jsdom';
import ImportDialog from './ImportDialog';
import { PreviewCards } from './PreviewCards';

beforeEach(() => {
  stubMatchMedia(false); // phone
  localStorage.clear(); // remembered column mappings (lib/import/memory.ts)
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

describe('B13 · coordinate chip only for a place name or a Maps link', () => {
  const card = (title: string) =>
    screen.getAllByTestId('preview-card').find((c) => c.textContent?.includes(title))!;

  it('a booking page link alone: no "chưa có tọa độ" (nothing to fix there)', () => {
    render(
      <PreviewCards
        startDate="2027-03-10"
        onChange={() => {}}
        editing={null}
        onEdit={() => {}}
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

describe('B10 · back from ③ keeps the edits, or asks before dropping them', () => {
  const steps = () => within(screen.getByRole('list', { name: 'Các bước nhập' }));
  const confirm = () => screen.queryByRole('dialog', { name: /chỗ đã sửa\?$/ });

  it('same columns: ③ → ② → Xem trước keeps the edit, nothing asked', async () => {
    await toPreview();
    fireEvent.click(tick('Hồ Xuân Hương'));
    fireEvent.click(steps().getByRole('button', { name: 'Quay lại bước Cột' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(confirm()).toBeNull();
    expect(tick('Hồ Xuân Hương').checked).toBe(false);
  });

  it('columns changed: asks "Bỏ 1 chỗ đã sửa?" — Hủy stays on ②, confirming rebuilds', async () => {
    await toPreview();
    fireEvent.click(tick('Hồ Xuân Hương'));
    fireEvent.click(steps().getByRole('button', { name: 'Quay lại bước Cột' }));
    fireEvent.change(screen.getByLabelText('Cột C'), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));

    const dlg = within(confirm()!);
    expect(dlg.getByRole('heading').textContent).toBe('Bỏ 1 chỗ đã sửa?');
    fireEvent.click(dlg.getByRole('button', { name: 'Hủy' }));
    expect(confirm()).toBeNull();
    expect(screen.getByLabelText('Cột C')).toBeDefined(); // still on ②

    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));
    fireEvent.click(within(confirm()!).getByRole('button', { name: 'Bỏ và xem trước' }));
    expect(tick('Hồ Xuân Hương').checked).toBe(true); // rebuilt from the source
  });

  it('putting the columns back as they were keeps the edits again', async () => {
    await toPreview();
    fireEvent.click(tick('Hồ Xuân Hương'));
    fireEvent.click(steps().getByRole('button', { name: 'Quay lại bước Cột' }));
    fireEvent.change(screen.getByLabelText('Cột C'), { target: { value: 'note' } });
    fireEvent.change(screen.getByLabelText('Cột C'), { target: { value: 'cost' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(confirm()).toBeNull();
    expect(tick('Hồ Xuân Hương').checked).toBe(false);
  });

  it('no edits: a changed mapping just rebuilds, nothing asked', async () => {
    await toPreview();
    fireEvent.click(steps().getByRole('button', { name: 'Quay lại bước Cột' }));
    fireEvent.change(screen.getByLabelText('Cột C'), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(confirm()).toBeNull();
    expect(screen.getAllByTestId('preview-card')).toHaveLength(3);
  });

  it('text source: ③ → ① → read the same text again keeps the edit', async () => {
    render(<ImportDialog onClose={() => {}} />);
    const read = async () =>
      act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Đọc nội dung đã dán/ }));
      });
    fireEvent.change(screen.getByLabelText('Dán nội dung'), {
      target: { value: 'Ngày 1\n7h Ăn sáng\n9h30 Tham quan chợ' },
    });
    await read();
    fireEvent.click(tick('Ăn sáng'));
    fireEvent.click(steps().getByRole('button', { name: 'Quay lại bước Nguồn' }));
    await read();
    expect(confirm()).toBeNull();
    expect(tick('Ăn sáng').checked).toBe(false);
  });
});

/** matchMedia whose answer can flip, notifying subscribers like a real resize. */
function resizableMedia(wide: boolean) {
  const listeners = new Set<() => void>();
  window.matchMedia = ((media: string) => ({
    get matches() {
      return wide;
    },
    media,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  })) as unknown as typeof window.matchMedia;
  return (next: boolean) => {
    wide = next;
    act(() => {
      listeners.forEach((fn) => fn());
    });
  };
}

describe('B14 · a half-typed cost survives the table ↔ cards switch', () => {
  it('typed in the table (no blur), window narrowed → the card shows the cost', async () => {
    const resize = resizableMedia(true);
    await toPreview();
    const cost = screen.getAllByRole('textbox', { name: 'Chi phí' })[1] as HTMLInputElement;
    fireEvent.change(cost, { target: { value: '120k' } }); // Hồ Xuân Hương, no blur
    resize(false);
    const card = screen
      .getAllByTestId('preview-card')
      .find((c) => c.textContent?.includes('Hồ Xuân Hương'))!;
    expect(card.textContent).toMatch(/120\.000/);
  });

  it('junk typed is kept as a warning, like a blur would', async () => {
    const resize = resizableMedia(true);
    await toPreview();
    const cost = screen.getAllByRole('textbox', { name: 'Chi phí' })[1] as HTMLInputElement;
    fireEvent.change(cost, { target: { value: 'abc' } });
    resize(false);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Lọc dòng' })).getByRole('button', {
        name: /^Có cảnh báo 1$/,
      }),
    );
    expect(screen.getAllByTestId('preview-card')[0]!.textContent).toContain('Hồ Xuân Hương');
  });
});

describe('B18 · table edits do not pin the target warnings to the row', () => {
  it('a duplicate whose cost is edited in the table stays a plain duplicate', async () => {
    stubMatchMedia(true); // desktop table
    const trip = createTrip({ name: 'Đà Lạt', startDate: '2027-03-10', endDate: '2027-03-11' });
    trip.days[0]!.activities.push({
      id: 'o',
      title: 'Chợ đêm',
      category: 'food',
      status: 'planned',
    });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<ImportDialog trip={trip} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Dán nội dung'), {
      target: { value: 'Ngày 1\nChợ đêm\nĂn tối' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Đọc nội dung đã dán/ }));
    });
    const summary = () => screen.getByTestId('import-summary').textContent;
    const before = summary();
    expect(tick('Chợ đêm').checked).toBe(false); // auto-unticked duplicate

    const cost = screen.getAllByRole('textbox', { name: 'Chi phí' })[0]!;
    fireEvent.change(cost, { target: { value: '50k' } });
    fireEvent.blur(cost);
    expect(tick('Chợ đêm').checked).toBe(false);
    expect(summary()).toBe(before); // still "bỏ chọn", not "bỏ qua dòng trùng"

    // New trip: nothing to duplicate any more → ticked, no stale warning.
    fireEvent.click(screen.getByRole('radio', { name: /Tạo chuyến đi mới/ }));
    expect(tick('Chợ đêm').checked).toBe(true);
    expect(screen.queryByText('Trùng hoạt động đã có')).toBeNull();
    expect(summary()).toContain('Nhập 2 hoạt động');
  });
});

describe('B17 · the edit Sheet and its draft survive crossing lg', () => {
  it('phone → open a row, type, window widened → Sheet still open with the draft; Lưu → table', async () => {
    const resize = resizableMedia(false);
    await toPreview();
    fireEvent.click(screen.getByRole('button', { name: /Sửa dòng:\s*Hồ Xuân Hương/ }));
    let sheet = within(screen.getByRole('dialog', { name: 'Sửa dòng' }));
    fireEvent.change(sheet.getByLabelText('Ghi chú'), { target: { value: 'đi bộ quanh hồ' } });

    resize(true); // rotate the tablet / widen the window
    sheet = within(screen.getByRole('dialog', { name: 'Sửa dòng' }));
    expect((sheet.getByLabelText('Ghi chú') as HTMLTextAreaElement).value).toBe('đi bộ quanh hồ');
    expect(screen.queryByRole('table')).toBeNull(); // cards kept while the Sheet is open

    fireEvent.click(sheet.getByRole('button', { name: 'Lưu dòng' }));
    expect(screen.getByRole('table')).toBeDefined(); // now the desktop table
    const notes = screen.getAllByRole('textbox', { name: 'Ghi chú' }) as HTMLTextAreaElement[];
    expect(notes.map((n) => n.value)).toContain('đi bộ quanh hồ');
  });
});
