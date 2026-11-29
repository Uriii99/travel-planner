// @vitest-environment jsdom
/** The preview shows each imported row in full: name, place, cost + paid, category, date. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ImportRow } from '../../lib/import/types';
import { PreviewTable } from './PreviewTable';

afterEach(cleanup);

const LONG = 'Nhà nghỉ Hoa Sứ (3 ngày 2 đêm) gần biển, nhận phòng sau 14h';
const rows: ImportRow[] = [
  {
    key: 'a',
    include: true,
    title: LONG,
    placeText: 'Nhà nghỉ Hoa Sứ Tuy Hòa',
    cost: 600000,
    paid: true,
    category: 'stay',
    warnings: ['no-date'],
  },
  {
    key: 'b',
    include: true,
    date: '2026-04-12',
    startTime: '10:00',
    title: 'Bún cá',
    placeText: 'Quán Bà Tư',
    cost: 80000,
    paid: false,
    category: 'food',
    warnings: [],
  },
];

describe('<PreviewTable>', () => {
  it('puts "Hoạt động" first with a fixed width so the name is readable', () => {
    render(<PreviewTable rows={rows} startDate="2026-04-11" onChange={() => {}} />);
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads.slice(1, 4)).toEqual(['Hoạt động', 'Ngày', 'Giờ']);
    const table = screen.getByRole('table');
    expect(table.className).toContain('table-fixed');
    expect(table.querySelectorAll('col')[1]!.className).toContain('w-[17rem]');
  });

  it('shows full name, place, category, cost, paid and a dd/mm/yyyy date', () => {
    render(<PreviewTable rows={rows} startDate="2026-04-11" onChange={() => {}} />);
    const [first, second] = screen.getAllByRole('row').slice(1);
    const a = within(first!);
    expect(a.getByLabelText<HTMLTextAreaElement>('Hoạt động').value).toBe(LONG);
    expect(a.getByLabelText<HTMLTextAreaElement>('Địa điểm').value).toBe('Nhà nghỉ Hoa Sứ Tuy Hòa');
    expect(a.getByLabelText<HTMLSelectElement>('Loại').value).toBe('stay');
    expect(a.getByText('600.000đ')).toBeDefined();
    expect(a.getByRole<HTMLInputElement>('checkbox', { name: 'đã trả' }).checked).toBe(true);
    expect(a.getByText('Chưa có ngày')).toBeDefined();
    const b = within(second!);
    expect(b.getByLabelText<HTMLInputElement>('Ngày').value).toBe('12/04/2026');
    expect(b.getByRole<HTMLInputElement>('checkbox', { name: 'đã trả' }).checked).toBe(false);
  });

  it('typing a date clears the date warnings of that row', () => {
    const onChange = vi.fn();
    render(<PreviewTable rows={rows} startDate="2026-04-11" onChange={onChange} />);
    const first = within(screen.getAllByRole('row')[1]!);
    const date = first.getByLabelText('Ngày');
    fireEvent.change(date, { target: { value: '11/04/2026' } });
    fireEvent.blur(date);
    expect(onChange).toHaveBeenCalledWith('a', {
      date: '2026-04-11',
      dayNumber: undefined,
      warnings: [],
    });
  });

  it('shows the maps link and whether it has coordinates', () => {
    const PIN = 'https://www.google.com/maps/@13.7765,109.2236,15z';
    const SHORT = 'https://maps.app.goo.gl/AbC';
    const linked: ImportRow[] = [
      {
        ...rows[1]!,
        key: 'p',
        link: PIN,
        place: { name: 'Quán Bà Tư', lat: 13.7765, lng: 109.2236, mapsUrl: PIN },
      },
      { ...rows[1]!, key: 's', title: 'Cafe', link: SHORT },
    ];
    render(<PreviewTable rows={linked} startDate="2026-04-11" onChange={() => {}} />);
    const [p, s] = screen
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r));
    expect(p!.getByLabelText<HTMLInputElement>('Link Google Maps').value).toBe(PIN);
    expect(p!.getByText(/có tọa độ/)).toBeDefined();
    expect(p!.getByRole('link', { name: 'Mở' }).getAttribute('href')).toBe(PIN);
    expect(s!.getByText(/Link rút gọn — chưa có tọa độ/)).toBeDefined();
    expect(s!.getByRole('button', { name: 'Lấy tọa độ' })).toBeDefined();
  });

  it('pasting a maps link with coordinates sets the place; javascript: is refused', () => {
    const onChange = vi.fn();
    render(<PreviewTable rows={rows} startDate="2026-04-11" onChange={onChange} />);
    const b = within(screen.getAllByRole('row')[2]!);
    const input = b.getByLabelText('Link Google Maps');
    fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(b.getByText(/Chỉ nhận link http/)).toBeDefined();

    const url = 'https://maps.google.com/?q=13.7765,109.2236';
    fireEvent.change(input, { target: { value: url } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith('b', {
      link: url,
      place: { name: 'Quán Bà Tư', lat: 13.7765, lng: 109.2236, mapsUrl: url },
      warnings: [],
    });
  });

  it('a pasted line break in the name stays on one line', () => {
    const onChange = vi.fn();
    render(<PreviewTable rows={rows} startDate="2026-04-11" onChange={onChange} />);
    const b = within(screen.getAllByRole('row')[2]!);
    fireEvent.change(b.getByLabelText('Hoạt động'), { target: { value: 'Bún cá\nchả cá' } });
    expect(onChange).toHaveBeenCalledWith('b', { title: 'Bún cá chả cá' });
  });
});
