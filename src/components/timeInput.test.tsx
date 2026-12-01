// @vitest-environment jsdom
/**
 * Issue #5: TimeInput — 24 h only, typing and the drum picker write the same value.
 * (Scroll physics is checked in real Chrome; here a settled scroll is simulated.)
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingForm } from '../features/bookings/BookingForm';
import { createTrip } from '../store/tripOps';
import { stubDialog, stubMatchMedia, stubPointerEvent } from '../test/jsdom';
import type { Booking } from '../types/trip';
import { TimeInput } from './TimeInput';

const changes: string[] = [];
function Field({ initial = '' }: { initial?: string }) {
  const [v, setV] = useState(initial);
  return (
    <TimeInput
      aria-label="Giờ bắt đầu"
      pickerTitle="Giờ bắt đầu"
      value={v}
      onChange={(x) => {
        changes.push(x);
        setV(x);
      }}
    />
  );
}

beforeEach(() => {
  stubMatchMedia(false); // phone → bottom sheet
  stubDialog();
  stubPointerEvent();
  changes.length = 0;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const input = () => screen.getByLabelText<HTMLInputElement>('Giờ bắt đầu');
const typeTime = (text: string) => {
  // Character by character, like a keyboard.
  for (const ch of text) fireEvent.change(input(), { target: { value: input().value + ch } });
};

describe('typing', () => {
  it('4 digits become HH:MM and are saved on blur', () => {
    render(<Field />);
    expect(input().getAttribute('inputmode')).toBe('numeric');
    typeTime('1830');
    expect(input().value).toBe('18:30');
    fireEvent.blur(input());
    expect(changes).toEqual(['18:30']);
  });

  it('an impossible hour or minute never gets typed', () => {
    render(<Field />);
    typeTime('27');
    expect(input().value).toBe('2');
    typeTime('3');
    typeTime('9');
    expect(input().value).toBe('23:');
  });

  it('an unfinished minute is not guessed: red, nothing saved', () => {
    render(<Field initial="08:00" />);
    fireEvent.change(input(), { target: { value: '18:3' } });
    fireEvent.blur(input());
    expect(changes).toEqual([]);
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/Giờ 00–23, phút 00–59/)).toBeDefined();
  });

  it('clearing the field saves "no time"', () => {
    render(<Field initial="08:00" />);
    fireEvent.change(input(), { target: { value: '' } });
    fireEvent.blur(input());
    expect(changes).toEqual(['']);
  });
});

describe('drum picker', () => {
  const open = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Giờ bắt đầu: mở bảng chọn giờ' }));
  const sheet = () => within(screen.getByRole('dialog', { name: 'Giờ bắt đầu' }));

  it('opens as a bottom sheet on phones with Giờ 0–23 and Phút 0–59 — no AM/PM', () => {
    render(<Field initial="06:30" />);
    open();
    expect(sheet().getByTestId('sheet-handle')).toBeDefined();
    const hours = sheet().getByRole('listbox', { name: 'Giờ' });
    const minutes = sheet().getByRole('listbox', { name: 'Phút' });
    expect(within(hours).getAllByRole('option')).toHaveLength(24);
    expect(within(minutes).getAllByRole('option')).toHaveLength(60);
    expect(sheet().queryByText(/AM|PM|SA|CH/)).toBeNull();
    expect(sheet().getByTestId('picked-time').textContent).toBe('06:30');
    expect(within(hours).getByRole('option', { selected: true }).textContent).toBe('06');
  });

  it('tap a number, arrow keys, "Xong" → the field gets the picked 24 h time', () => {
    render(<Field initial="06:30" />);
    open();
    const hours = sheet().getByRole('listbox', { name: 'Giờ' });
    fireEvent.click(within(hours).getByRole('option', { name: '18' }));
    fireEvent.keyDown(sheet().getByRole('listbox', { name: 'Phút' }), { key: 'ArrowDown' });
    expect(sheet().getByTestId('picked-time').textContent).toBe('18:31');
    fireEvent.click(sheet().getByRole('button', { name: 'Xong' }));
    expect(changes).toEqual(['18:31']);
    expect(input().value).toBe('18:31');
    expect(screen.queryByRole('dialog', { name: 'Giờ bắt đầu' })).toBeNull();
  });

  it('a scroll that settles picks the row in the middle band', () => {
    vi.useFakeTimers();
    render(<Field initial="06:30" />);
    open();
    const hours = sheet().getByRole('listbox', { name: 'Giờ' });
    hours.scrollTop = 44 * 21 + 10; // closest row: 21
    fireEvent.scroll(hours);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(sheet().getByTestId('picked-time').textContent).toBe('21:30');
  });

  it('"Xóa giờ" clears the field; desktop uses a centred dialog instead of a sheet', () => {
    render(<Field initial="06:30" />);
    open();
    fireEvent.click(sheet().getByRole('button', { name: 'Xóa giờ' }));
    expect(changes).toEqual(['']);
    cleanup();
    stubMatchMedia(true);
    render(<Field initial="06:30" />);
    open();
    expect(screen.queryByTestId('sheet-handle')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Giờ bắt đầu' })).toBeDefined();
  });
});

describe('booking form uses date + 24 h time (no datetime-local)', () => {
  it('a flight at 06:30 is saved as YYYY-MM-DDT06:30', () => {
    const trip = createTrip({ name: 'Quy Nhơn', startDate: '2026-12-18', endDate: '2026-12-20' });
    const onSave = vi.fn<(b: Omit<Booking, 'id'>) => void>();
    render(<BookingForm trip={trip} onSave={onSave} onClose={() => {}} />);
    expect(document.querySelector('input[type="datetime-local"]')).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Tên/), { target: { value: 'VN1621 UIH → SGN' } });
    const time = screen.getByLabelText('Khởi hành — giờ');
    expect(time.getAttribute('value') ?? (time as HTMLInputElement).value).toBe('08:00');
    fireEvent.change(time, { target: { value: '06:30' } });
    fireEvent.blur(time);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));
    expect(onSave.mock.calls[0]![0].start).toBe('2026-12-18T06:30');
  });
});
