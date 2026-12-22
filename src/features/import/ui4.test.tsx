// @vitest-environment jsdom
/**
 * GĐ 6 UI-4: import on phones — step bar (go back, no jumping ahead, ② only for tables),
 * preview cards + edit Sheet, quick filters, the summary before saving (same numbers as
 * applyImport), the Sheet primitive, and that "Nhập vào ngày này" still lands on the
 * picked day. All data invented. Parsing runs inline (no Worker in jsdom).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sheet } from '../../components/Sheet';
import { applyImport } from '../../lib/import/apply';
import type { ImportRow } from '../../lib/import/types';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubPointerEvent } from '../../test/jsdom';
import type { Trip } from '../../types/trip';
import ImportDialog from './ImportDialog';
import { summarizeImport, summaryLine } from './summary';

const TSV = [
  'Ngày\tHoạt động\tChi phí\tĐã thanh toán',
  // First data row without a date: nothing above it to inherit from → "Chưa có ngày".
  '\tVé xe giường nằm\t\t',
  '10/03/2027\tĂn sáng bánh căn\t50k\tTRUE',
  '10/03/2027\tHồ Xuân Hương\t\t',
  '11/03/2027\tVé cáp treo\t250k\tTRUE',
].join('\n');
const TEXT = 'Ngày 1\n7h Ăn sáng\n9h30 Tham quan chợ';

beforeEach(() => {
  stubMatchMedia(false); // phone
  stubDialog();
  stubPointerEvent();
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(cleanup);

async function paste(text: string) {
  fireEvent.change(screen.getByLabelText('Dán nội dung'), { target: { value: text } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Đọc nội dung đã dán/ }));
  });
}
const steps = () => within(screen.getByRole('list', { name: 'Các bước nhập' }));

describe('step bar', () => {
  it('table source: ① → ② Cột → ③, go back to ② and ①, never jump ahead', async () => {
    render(<ImportDialog onClose={() => {}} />);
    expect(steps().getByText('Nguồn').parentElement?.getAttribute('aria-current')).toBe('step');
    // Later steps are plain text, not buttons.
    expect(steps().queryAllByRole('button')).toHaveLength(0);

    await paste(TSV);
    await screen.findByLabelText('Cột A'); // the column step is shown
    expect(steps().getByText('Cột').parentElement?.getAttribute('aria-current')).toBe('step');
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(steps().getByText('Xem trước').parentElement?.getAttribute('aria-current')).toBe('step');

    fireEvent.click(steps().getByRole('button', { name: 'Quay lại bước Cột' }));
    expect(steps().getByText('Cột').parentElement?.getAttribute('aria-current')).toBe('step');
    expect(screen.getByLabelText('Cột A')).toBeDefined(); // the mapping table is back
    fireEvent.click(steps().getByRole('button', { name: 'Quay lại bước Nguồn' }));
    expect(screen.getByLabelText('Dán nội dung')).toBeDefined();
  });

  it('pasted text has no column step: ① → ③', async () => {
    render(<ImportDialog onClose={() => {}} />);
    await paste(TEXT);
    await screen.findByTestId('import-summary');
    expect(steps().queryByText('Cột')).toBeNull();
    expect(steps().getByText('Xem trước').parentElement?.getAttribute('aria-current')).toBe('step');
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(screen.getByLabelText('Dán nội dung')).toBeDefined();
  });
});

describe('preview on a phone', () => {
  async function toPreview() {
    render(<ImportDialog onClose={() => {}} />);
    await paste(TSV);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem trước' }));
  }

  it('cards instead of the 80rem table, with every field shown', async () => {
    await toPreview();
    expect(screen.queryByRole('table')).toBeNull();
    const cards = screen.getAllByTestId('preview-card');
    expect(cards).toHaveLength(4);
    const first = within(cards[1]!);
    expect(first.getByText('Ăn sáng bánh căn')).toBeDefined();
    expect(first.getByText(/10\/03\/2027/)).toBeDefined();
    expect(first.getByText('50.000đ')).toBeDefined();
    expect(first.getByText('đã trả')).toBeDefined();
    expect(first.getByText('Ăn uống')).toBeDefined(); // category chip
    const undated = within(cards[0]!);
    expect(undated.getByText('Chưa có ngày', { selector: 'span.block' })).toBeDefined();
    expect(undated.getAllByText('Chưa có ngày')).toHaveLength(2); // + the warning chip
  });

  it('quick filters count and filter; unticking moves a row into "Bỏ chọn"', async () => {
    await toPreview();
    const group = within(screen.getByRole('group', { name: 'Lọc dòng' }));
    expect(group.getByRole('button', { name: 'Tất cả 4' })).toBeDefined();
    expect(group.getByRole('button', { name: 'Có cảnh báo 1' })).toBeDefined(); // no date
    const offBefore = group.getByRole('button', { name: /Bỏ chọn \d/ }).textContent;

    fireEvent.click(screen.getByRole('checkbox', { name: 'Nhập dòng Hồ Xuân Hương' }));
    const off = group.getByRole('button', { name: /Bỏ chọn \d/ });
    expect(Number(off.textContent!.match(/\d+/)![0])).toBe(Number(offBefore!.match(/\d+/)![0]) + 1);
    fireEvent.click(off);
    expect(off.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByTestId('preview-card').map((c) => c.textContent)).toContainEqual(
      expect.stringContaining('Hồ Xuân Hương'),
    );
    fireEvent.click(group.getByRole('button', { name: 'Có cảnh báo 1' }));
    expect(screen.getAllByTestId('preview-card')).toHaveLength(1);
  });

  it('tapping a card opens the edit Sheet; Lưu applies, ✕ discards', async () => {
    await toPreview();
    fireEvent.click(screen.getByRole('button', { name: /Sửa dòng:\s*Vé cáp treo/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Sửa dòng' }));
    expect(sheet.getByTestId('sheet-handle')).toBeDefined();
    fireEvent.change(sheet.getByLabelText('Hoạt động'), { target: { value: 'Cáp treo Đà Lạt' } });
    fireEvent.change(sheet.getByLabelText('Chi phí'), { target: { value: '1tr5' } });
    expect(sheet.getByText('= 1.500.000đ')).toBeDefined();
    fireEvent.click(sheet.getByRole('button', { name: 'Lưu dòng' }));
    expect(screen.queryByRole('dialog', { name: 'Sửa dòng' })).toBeNull();
    const card = screen.getByRole('button', { name: /Sửa dòng:\s*Cáp treo Đà Lạt/ });
    expect(within(card).getByText('1.500.000đ')).toBeDefined();

    // ✕ throws the draft away.
    fireEvent.click(card);
    const again = within(screen.getByRole('dialog', { name: 'Sửa dòng' }));
    fireEvent.change(again.getByLabelText('Hoạt động'), { target: { value: 'Bỏ đi' } });
    fireEvent.click(again.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByText('Bỏ đi')).toBeNull();
  });

  it('summary before saving matches what is written', async () => {
    await toPreview();
    const line = screen.getByTestId('import-summary').textContent!;
    // 3 dated rows on 2 days; 2 paid rows → 300.000đ; undated row not imported.
    expect(line).toContain('Nhập 3 hoạt động vào 2 ngày');
    expect(line).toContain('2 khoản chi 300.000đ');
    expect(line).toContain('0 điểm có tọa độ');
    fireEvent.click(screen.getByRole('button', { name: /Nhập 3 hoạt động/ }));
    const trip = useTrips.getState().trips[0]!;
    expect(trip.days.flatMap((d) => d.activities)).toHaveLength(3);
    expect(trip.expenses.reduce((s, e) => s + e.amount, 0)).toBe(300_000);
    expect(trip.expenses.every((e) => e.source === 'import')).toBe(true);
  });

  it('desktop keeps the table, fed by the same filtered rows', async () => {
    stubMatchMedia(true);
    await toPreview();
    expect(screen.queryAllByTestId('preview-card')).toHaveLength(0);
    expect(screen.getByRole('table')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Có cảnh báo 1' }));
    expect(screen.getAllByRole('row')).toHaveLength(2); // header + the undated row
  });
});

describe('"Nhập vào ngày này" still anchors on the picked day (UI-2 fix)', () => {
  it('plain pasted text lands on defaultDate, not the trip start', async () => {
    const trip: Trip = createTrip({
      name: 'Đà Lạt',
      startDate: '2027-03-10',
      endDate: '2027-03-12',
    });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<ImportDialog trip={trip} defaultDate="2027-03-12" onClose={() => {}} />);
    await paste('Ăn sáng 7h\nTham quan 9h30');
    expect((await screen.findByTestId('import-summary')).textContent).toContain(
      'Nhập 2 hoạt động vào 1 ngày',
    );
    expect(screen.getAllByTestId('preview-card')[0]!.textContent).toContain('12/03/2027');
    fireEvent.click(screen.getByRole('button', { name: /Nhập 2 hoạt động/ }));
    const saved = useTrips.getState().trips[0]!;
    expect(saved.days.find((d) => d.date === '2027-03-12')!.activities).toHaveLength(2);
  });
});

describe('Sheet save keeps target-derived state out of the raw row (review PR UI-4)', () => {
  it('a duplicate edited in the sheet is ticked again when the target becomes a new trip', async () => {
    const trip: Trip = createTrip({
      name: 'Đà Lạt',
      startDate: '2027-03-10',
      endDate: '2027-03-11',
    });
    trip.days[0]!.activities.push({
      id: 'old',
      title: 'Chợ đêm',
      category: 'food',
      status: 'planned',
    });
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<ImportDialog trip={trip} onClose={() => {}} />);
    await paste('Ngày 1\nChợ đêm\nĂn tối');
    await screen.findByTestId('import-summary');

    const dup = () => screen.getByRole('checkbox', { name: 'Nhập dòng Chợ đêm' });
    expect((dup() as HTMLInputElement).checked).toBe(false); // auto-unticked duplicate
    expect(screen.getByText('Trùng hoạt động đã có')).toBeDefined();

    // Edit only the note, save.
    fireEvent.click(screen.getByRole('button', { name: /Sửa dòng:\s*Chợ đêm/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Sửa dòng' }));
    fireEvent.change(sheet.getByLabelText('Ghi chú'), { target: { value: 'mua quà' } });
    fireEvent.click(sheet.getByRole('button', { name: 'Lưu dòng' }));
    expect((dup() as HTMLInputElement).checked).toBe(false); // still a duplicate here

    // New trip: nothing to duplicate → the row is ticked again, no stale warning.
    fireEvent.click(screen.getByRole('radio', { name: /Tạo kế hoạch mới/ }));
    expect((dup() as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText('Trùng hoạt động đã có')).toBeNull();
    expect(screen.getByTestId('import-summary').textContent).toContain('Nhập 2 hoạt động');
  });

  it('unticking in the sheet is still saved', async () => {
    render(<ImportDialog onClose={() => {}} />);
    await paste(TEXT);
    await screen.findByTestId('import-summary');
    fireEvent.click(screen.getByRole('button', { name: /Sửa dòng:\s*Ăn sáng/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Sửa dòng' }));
    fireEvent.click(sheet.getByRole('checkbox', { name: 'Nhập dòng này' }));
    fireEvent.click(sheet.getByRole('button', { name: 'Lưu dòng' }));
    expect(
      (screen.getByRole('checkbox', { name: 'Nhập dòng Ăn sáng' }) as HTMLInputElement).checked,
    ).toBe(false);
  });
});

describe('summarizeImport', () => {
  const row = (over: Partial<ImportRow> & { key: string; title: string }): ImportRow => ({
    include: true,
    category: 'sight',
    warnings: [],
    ...over,
  });

  it('counts only new activities/expenses of a merge, and duplicates as skipped', () => {
    const trip = createTrip({ name: 'X', startDate: '2027-03-10', endDate: '2027-03-11' });
    trip.days[0]!.activities.push({
      id: 'old',
      title: 'Chợ đêm',
      category: 'food',
      status: 'planned',
    });
    const rows = [
      row({ key: 'a', title: 'Chợ đêm', date: '2027-03-10' }), // duplicate → skipped
      row({
        key: 'b',
        title: 'Thung lũng',
        date: '2027-03-11',
        cost: 100_000,
        paid: true,
        place: { name: 'TL', lat: 11.9, lng: 108.4 },
      }),
      row({ key: 'c', title: 'Không chọn', date: '2027-03-11', include: false }),
    ];
    const target = { kind: 'existing' as const, trip, extend: false };
    const s = summarizeImport(rows, target, { paidAsExpenses: true });
    const res = applyImport(rows, target, { paidAsExpenses: true });
    expect(res.ok && s.ok).toBe(true);
    if (!s.ok || !res.ok) return;
    expect(s).toMatchObject({
      activities: res.added,
      skipped: res.skipped,
      expenses: res.expensesAdded,
      days: 1,
      expenseTotal: 100_000,
      withCoords: 1,
    });
    expect(summaryLine(s)).toBe(
      'Nhập 1 hoạt động vào 1 ngày · 1 khoản chi 100.000đ · 1 điểm có tọa độ · bỏ qua 1 dòng trùng/đầy ngày',
    );
  });

  it('nothing placeable → the same error applyImport gives', () => {
    const s = summarizeImport(
      [row({ key: 'x', title: 'A', include: false })],
      {
        kind: 'new',
        name: 'N',
        startDate: '2027-01-01',
      },
      {},
    );
    expect(s).toEqual({ ok: false, error: 'Chưa chọn dòng nào hợp lệ để nhập.' });
  });
});

describe('Sheet', () => {
  function renderSheet() {
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="Thử">
        <p>Nội dung</p>
      </Sheet>,
    );
    return { onClose, handle: screen.getByTestId('sheet-handle') };
  }

  it('pulling the handle down past 80 px closes it', () => {
    const { onClose, handle } = renderSheet();
    fireEvent.pointerDown(handle, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 160, pointerId: 1 });
    expect(handle.closest('dialog')!.style.transform).toBe('translateY(60px)');
    fireEvent.pointerMove(handle, { clientY: 220, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 220, pointerId: 1 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a short pull springs back; pulling up does nothing; ✕ closes', () => {
    const { onClose, handle } = renderSheet();
    fireEvent.pointerDown(handle, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 40, pointerId: 1 }); // upwards: clamped to 0
    expect(handle.closest('dialog')!.style.transform).toBe('translateY(0px)');
    fireEvent.pointerMove(handle, { clientY: 150, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 150, pointerId: 1 });
    expect(onClose).not.toHaveBeenCalled();
    expect(handle.closest('dialog')!.style.transform).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
