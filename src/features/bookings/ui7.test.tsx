// @vitest-environment jsdom
/**
 * GĐ 8 UI-7: F15 (no duplicate "Địa điểm" label in the booking form — the outer form
 * label is the only one; ActivityDialog keeps PlaceField's built-in label as its ONLY
 * one), roomier booking-type buttons, the import stepper's circle anatomy (✓ done /
 * number otherwise), the F22 404 page (brand header + mark + primary way back), and the
 * "Hành lý" → "Chuẩn bị" rename on the user-facing spots not already covered elsewhere.
 * All data invented.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { BookingForm } from './BookingForm';
import { ActivityDialog } from '../itinerary/ActivityDialog';
import { ImportSteps } from '../import/ImportSteps';
import { NotFound } from '../../components/NotFound';

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(cleanup);

const trip = () => createTrip({ name: 'Quy Nhơn', startDate: '2099-01-01', endDate: '2099-01-06' });

describe('F15 — booking form labels', () => {
  it('the place area has exactly ONE label — PlaceField’s built-in one is hidden', () => {
    render(<BookingForm trip={trip()} onSave={() => {}} onClose={() => {}} />);
    // PlaceField would render a bare "Địa điểm" div on top of the form's own
    // "Địa điểm (tuỳ chọn)" — exactly ONE such label may exist (the outer one).
    expect(screen.getAllByText('Địa điểm')).toHaveLength(1);
  });

  it('ActivityDialog still shows the built-in label — there it is the ONLY one', () => {
    const t = trip();
    useTrips.setState({ trips: [t], hydrated: true });
    render(
      <ActivityDialog
        days={t.days}
        dayId={t.days[0]!.id}
        onClose={() => {}}
        onSave={() => {}}
        onDelete={() => {}}
        near={null}
      />,
    );
    expect(screen.getByText('Địa điểm')).toBeDefined();
  });

  it('type picker: 3 equal columns at every width, labels never wrap, no sub-caption text', () => {
    render(<BookingForm trip={trip()} onSave={() => {}} onClose={() => {}} />);
    const group = screen.getByRole('group', { name: 'Loại đặt chỗ' });
    expect(group.className).toContain('grid-cols-3');
    expect(group.className).not.toContain('sm:grid-cols-6');
    for (const btn of within(group).getAllByRole('button')) {
      expect(btn.className).toContain('min-h-11');
      expect(btn.className).toContain('whitespace-nowrap');
      expect(btn.className).not.toContain('text-xs');
    }
  });
});

describe('import stepper anatomy', () => {
  it('done steps show a ✓ instead of the number; current/upcoming keep theirs', () => {
    render(<ImportSteps current="preview" hasColumns onGo={() => {}} />);
    const list = screen.getByRole('list', { name: 'Các bước nhập' });
    const doneBtn = within(list).getByRole('button', { name: 'Quay lại bước Nguồn' });
    // ✓ is a lucide svg inside the circle — the number "1" is gone.
    expect(doneBtn.querySelector('svg')).not.toBeNull();
    expect(within(doneBtn).queryByText('1')).toBeNull();
    // Current step (preview) still carries its number.
    const current = within(list).getByText('Xem trước').parentElement!;
    expect(current.getAttribute('aria-current')).toBe('step');
    expect(within(current).getByText('3')).toBeDefined();
  });

  it('the column step keeps the full-flow numbering when it exists', () => {
    render(<ImportSteps current="source" hasColumns={false} onGo={() => {}} />);
    const list = screen.getByRole('list', { name: 'Các bước nhập' });
    expect(within(list).queryByText('Cột')).toBeNull();
    expect(within(list).getByText('3')).toBeDefined(); // Xem trước stays ③, not renumbered
  });
});

describe('F22 — 404 page', () => {
  it('has the brand header, the mark, the message and a primary way back', () => {
    render(<NotFound message="Không tìm thấy trang này." />);
    expect(screen.getByText('Sổ Tay Chuyến Đi')).toBeDefined();
    // Header mark + hero mark.
    expect(document.querySelectorAll('[data-brand-mark]').length).toBe(2);
    expect(screen.getByRole('heading', { name: 'Không tìm thấy trang này.' })).toBeDefined();
    const home = screen.getByRole('link', { name: 'Về danh sách kế hoạch' });
    expect(home.getAttribute('href')).toBe('/');
    expect(home.className).toContain('bg-brand-400'); // a real button, not a bare text link
  });
});

describe('#71 · a typed end date that is not a date blocks the save', () => {
  it('"ss" in the hotel end date: nothing is saved and the message says the format', () => {
    const onSave = vi.fn();
    render(<BookingForm trip={trip()} onSave={onSave} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Khách sạn' }));
    fireEvent.change(screen.getByLabelText('Tên (vd VN245 HN–Đà Nẵng)'), {
      target: { value: 'Meek House' },
    });
    fireEvent.change(screen.getByLabelText('Nhận phòng — ngày'), {
      target: { value: '14/12/2099' },
    });
    fireEvent.blur(screen.getByLabelText('Nhận phòng — ngày'));
    fireEvent.change(screen.getByLabelText('Trả phòng — ngày'), { target: { value: 'ss' } });
    fireEvent.blur(screen.getByLabelText('Trả phòng — ngày'));
    fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Ngày dạng dd/mm/yyyy (vd 14/12/2026)')).toBeDefined();
  });
});
