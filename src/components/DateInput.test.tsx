// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { formatDateVi, parseDateVi } from '../lib/dates';
import { DateInput } from './DateInput';

afterEach(cleanup);

describe('dd/mm/yyyy helpers', () => {
  it('formats ISO day-first', () => {
    expect(formatDateVi('2026-08-09')).toBe('09/08/2026');
    expect(formatDateVi('')).toBe('');
  });

  it('parses day-first text and ISO, rejects impossible dates', () => {
    expect(parseDateVi('9/8/2026')).toBe('2026-08-09');
    expect(parseDateVi('09-08-26')).toBe('2026-08-09');
    expect(parseDateVi('09.08.2026')).toBe('2026-08-09');
    expect(parseDateVi('2026-08-09')).toBe('2026-08-09');
    expect(parseDateVi('31/02/2026')).toBeNull();
    expect(parseDateVi('08/13/2026')).toBeNull(); // month 13: not US order
    expect(parseDateVi('abc')).toBeNull();
  });
});

function Harness({ initial = '2026-08-08', allowEmpty = false }) {
  const [v, setV] = useState(initial);
  return (
    <>
      <DateInput aria-label="Ngày" value={v} onChange={setV} allowEmpty={allowEmpty} showWeekday />
      <output data-testid="iso">{v}</output>
      <button type="button" onClick={() => setV('2026-08-10')}>
        set
      </button>
    </>
  );
}

describe('<DateInput>', () => {
  const input = () => screen.getByLabelText<HTMLInputElement>('Ngày');

  it('shows dd/mm/yyyy and the weekday whatever the browser locale', () => {
    render(<Harness />);
    expect(input().value).toBe('08/08/2026');
    expect(input().type).toBe('text');
    expect(screen.getByText('Thứ 7')).toBeDefined();
  });

  it('commits a typed date on blur and on Enter', () => {
    render(<Harness />);
    fireEvent.change(input(), { target: { value: '9/8/2026' } });
    fireEvent.blur(input());
    expect(screen.getByTestId('iso').textContent).toBe('2026-08-09');
    expect(input().value).toBe('09/08/2026');
    fireEvent.change(input(), { target: { value: '10/08/2026' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(screen.getByTestId('iso').textContent).toBe('2026-08-10');
  });

  it('marks a bad date instead of saving it', () => {
    render(<Harness />);
    fireEvent.change(input(), { target: { value: '31/02/2026' } });
    fireEvent.blur(input());
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByTestId('iso').textContent).toBe('2026-08-08');
  });

  it('follows a value set from outside (bulk "Gán ngày")', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('set'));
    expect(input().value).toBe('10/08/2026');
  });

  it('can be cleared only when allowed', () => {
    render(<Harness allowEmpty />);
    fireEvent.change(input(), { target: { value: '' } });
    fireEvent.blur(input());
    expect(screen.getByTestId('iso').textContent).toBe('');
    cleanup();
    render(<Harness />);
    fireEvent.change(input(), { target: { value: '' } });
    fireEvent.blur(input());
    expect(input().value).toBe('08/08/2026');
  });
});
