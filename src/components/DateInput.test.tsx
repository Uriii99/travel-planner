// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoSlash, formatDateVi, parseDateVi } from '../lib/dates';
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

  it('keypad ISO (yyyymmdd) only when day-first is no date at all (PR #60 review)', () => {
    expect(parseDateVi('20260115')).toBe('2026-01-15');
    expect(parseDateVi('20/260115')).toBe('2026-01-15'); // what autoSlash leaves
    expect(parseDateVi('20012027')).toBe('2027-01-20'); // day first wins when it is a date
    // keypad ISO for 2001–2012: never a year before 1900 (PR #60 review)
    expect(parseDateVi('20/11/1225', true)).toBe('2011-12-25'); // what autoSlash leaves
    expect(parseDateVi('20101231')).toBe('2010-12-31'); // digits only: keypad ISO
    expect(parseDateVi('20/12/0506', true)).toBe('2012-05-06'); // keypad: no day-first date
    expect(parseDateVi('20/12/0215')).toBeNull(); // own slashes, a 3-digit slip (PR #60 review)
    expect(parseDateVi('20/01/0520')).toBeNull();
    // slashes typed by the user: a year slip is red, never another date (PR #60 review)
    expect(parseDateVi('20/01/1015')).toBeNull();
    expect(parseDateVi('20/11/1225')).toBeNull();
    expect(parseDateVi('15/01/1850')).toBeNull();
    expect(parseDateVi('20261315')).toBeNull(); // month 13 either way
  });

  it('issue #58: digits only — ddmmyyyy and ddmmyy (a phone keypad has no "/")', () => {
    expect(parseDateVi('15012027')).toBe('2027-01-15');
    expect(parseDateVi('150127')).toBe('2027-01-15');
    expect(parseDateVi(' 09082026 ')).toBe('2026-08-09');
    expect(parseDateVi('31022026')).toBeNull(); // no 31 February either way
    expect(parseDateVi('08132026')).toBeNull(); // still day first
    expect(parseDateVi('1501202')).toBeNull(); // 7 digits: ambiguous, rejected
    expect(parseDateVi('15012')).toBeNull();
  });

  it('issue #58: autoSlash adds "/" while typing forward, never twice', () => {
    expect(autoSlash('1', '15', true)).toBe('15/');
    expect(autoSlash('15/0', '15/01', true)).toBe('15/01/');
    expect(autoSlash('9/0', '9/08', true)).toBe('9/08/');
    expect(autoSlash('15/', '15//', true)).toBe('15/'); // habit "/" after ours: dropped
    // "-" / "." after ours replaces it: "15-01-2027" typed in full stays (PR #60 review)
    expect(autoSlash('15/', '15/-', true)).toBe('15-');
    expect(autoSlash('15/', '15/.', true)).toBe('15.');
    expect(autoSlash('15-0', '15-01', true)).toBe('15-01'); // no "/" into a dashed date
    // ISO typed by hand: "-" after "20/26" (no month 26, so no "/") makes a year
    expect(autoSlash('20/26', '20/26-', true)).toBe('2026-');
    // …but only when it cannot be a day/month: 20/12 is 20 December + a habit "-"
    // "-" after four digits can only be ISO (a dd-mm typer put "-" after the day): any
    // year, 2001–2012 included (PR #60 review)
    expect(autoSlash('20/12/', '20/12/-', true)).toBe('2012-');
    expect(autoSlash('20/26/', '20/26/-', true)).toBe('2026-');
    expect(autoSlash('20/', '20/-', true)).toBe('20-'); // the dd-mm-yyyy typer
    expect(autoSlash('15/30/', '15/30/-', true)).toBe('15/30-'); // not 19xx/20xx
    expect(autoSlash('2026-1', '2026-12', true)).toBe('2026-12');
    expect(autoSlash('15/01/202', '15/01/2027', true)).toBe('15/01/2027');
    expect(autoSlash('15/', '15', true)).toBe('15'); // deleting: left alone
    expect(autoSlash('1', '15', false)).toBe('15'); // editing in the middle
    expect(autoSlash('', '15012027', true)).toBe('15012027'); // a paste
    expect(autoSlash('9', '9/', true)).toBe('9/'); // own separator after one digit kept
    // only after a possible day / month (PR #60 review): "51" is not a day — no "51/"
    expect(autoSlash('5', '51', true)).toBe('51');
    expect(autoSlash('00', '00', true)).toBe('00');
    expect(autoSlash('15/1', '15/13', true)).toBe('15/13');
    // a mistyped month is never silently rewritten into a year (PR #60 review)
    expect(autoSlash('20/1', '20/13', true)).toBe('20/13');
    expect(autoSlash('20/26', '20/260', true)).toBe('20/260'); // keypad ISO: parsed later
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

  it('issue #58: typing 15012027 on a numeric keypad reads 15/01/2027 and saves', () => {
    render(<Harness />);
    fireEvent.change(input(), { target: { value: '' } }); // field cleared first
    for (const ch of '15012027') {
      // one key at a time, appended to whatever the field shows (our "/" included)
      fireEvent.change(input(), { target: { value: input().value + ch } });
    }
    expect(input().value).toBe('15/01/2027');
    fireEvent.blur(input());
    expect(input().getAttribute('aria-invalid')).toBeNull();
    expect(screen.getByTestId('iso').textContent).toBe('2027-01-15');
  });

  it('issue #58: digits pasted in one go are accepted on blur', () => {
    render(<Harness />);
    fireEvent.change(input(), { target: { value: '15012027' } });
    fireEvent.blur(input());
    expect(input().value).toBe('15/01/2027');
    expect(screen.getByTestId('iso').textContent).toBe('2027-01-15');
  });

  it('ISO and dd-mm-yyyy typed key by key still save (PR #60 review)', () => {
    render(<Harness />);
    const type = (text: string) => {
      fireEvent.change(input(), { target: { value: '' } });
      for (const ch of text) fireEvent.change(input(), { target: { value: input().value + ch } });
      fireEvent.blur(input());
    };
    type('2026-12-07');
    expect(screen.getByTestId('iso').textContent).toBe('2026-12-07');
    expect(input().value).toBe('07/12/2026');
    type('15-01-2027');
    expect(screen.getByTestId('iso').textContent).toBe('2027-01-15');
    type('20-12-2026'); // 20 December, not the year 2012 (PR #60 review)
    expect(screen.getByTestId('iso').textContent).toBe('2026-12-20');
    type('2012-05-01'); // an ISO year that also looks like a month (PR #60 review)
    expect(screen.getByTestId('iso').textContent).toBe('2012-05-01');
    type('20260115'); // ISO on a numeric keypad (no "-")
    expect(screen.getByTestId('iso').textContent).toBe('2026-01-15');
    expect(input().value).toBe('15/01/2026');
    type('20111225'); // keypad ISO with a month ≤ 12 after "20" (PR #60 review)
    expect(screen.getByTestId('iso').textContent).toBe('2011-12-25');
    expect(input().value).toBe('25/12/2011');
    type('20/01/1015'); // own slashes, a slip for 2015: red, nothing saved (PR #60 review)
    expect(screen.getByTestId('iso').textContent).toBe('2011-12-25');
    expect(input().getAttribute('aria-invalid')).toBe('true');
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

describe('<DateInput> calendar on iOS (issue #57)', () => {
  const picker = () => screen.getByLabelText<HTMLInputElement>('Chọn ngày trên lịch');
  const pointer = (fine: boolean) =>
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: fine && q === '(pointer: fine)' }));
  afterEach(() => vi.unstubAllGlobals());

  it('the tap lands on the real date input: over the icon, 44 wide, inside the field', () => {
    render(<Harness />);
    const el = picker();
    expect(el.type).toBe('date');
    expect(el.value).toBe('2026-08-08');
    expect(el.className.split(' ')).toEqual(
      expect.arrayContaining(['absolute', 'inset-y-0', 'right-0', 'w-11', 'opacity-0']),
    );
    expect(el.className).not.toMatch(/pointer-events-none|\bh-0\b|\bw-0\b/);
    // never sticking out of the field's own box (it would catch the next row's taps)
    expect(el.className).not.toMatch(/(^|\s)-(m|inset|top|bottom)/);
    expect(el.parentElement!.className).toContain('relative'); // the field box
    expect(el.parentElement!.querySelector('svg')).not.toBeNull(); // the icon under it
    expect(el.tabIndex).toBe(-1); // keyboard users type the date
  });

  it('touch: no showPicker() — the direct tap opens the wheel itself', () => {
    pointer(false);
    render(<Harness />);
    const show = vi.fn();
    picker().showPicker = show;
    fireEvent.click(picker());
    expect(show).not.toHaveBeenCalled();
  });

  const UA = {
    chrome:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
    ipadSafari:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    androidChrome:
      'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    ipadChrome:
      'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
  };
  // by the user agent: `userAgentData` is missing over plain http (LAN) — PR #60 review
  const browser = (ua: string) =>
    Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
  const chromium = (on: boolean) => browser(on ? UA.chrome : UA.ipadSafari);
  afterEach(() => Reflect.deleteProperty(navigator, 'userAgent'));

  it('Chromium + mouse: showPicker() opens it; the click itself is never cancelled', () => {
    pointer(true);
    chromium(true);
    render(<Harness />);
    const show = vi.fn();
    picker().showPicker = show;
    expect(fireEvent.click(picker())).toBe(true); // not swallowed if showPicker is refused
    expect(show).toHaveBeenCalledTimes(1);
    picker().showPicker = () => {
      throw new DOMException('not allowed', 'NotAllowedError');
    };
    expect(fireEvent.click(picker())).toBe(true); // refused: the click still focuses
  });

  it('Firefox / Safari / iPad + trackpad / Android + mouse: their own click opens it — no showPicker() (PR #60 review)', () => {
    pointer(true); // a mouse…
    for (const ua of [UA.ipadSafari, UA.ipadChrome, UA.androidChrome]) {
      browser(ua); // …but not Chromium (Chrome on iPad is WebKit)
      render(<Harness />);
      const show = vi.fn();
      picker().showPicker = show;
      expect(fireEvent.click(picker())).toBe(true);
      expect(show).not.toHaveBeenCalled(); // no second open toggling it shut
      cleanup();
    }
  });

  it('Chrome’s own indicator is hidden: showPicker() is the only opener (PR #60 review)', () => {
    pointer(true);
    chromium(true);
    render(<Harness />);
    expect(picker().className).toContain('[&::-webkit-calendar-picker-indicator]:hidden');
  });

  it('Firefox and headless Chrome with a mouse: showPicker() opens it too (PR #60 review)', () => {
    pointer(true);
    const headless =
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36';
    for (const ua of [UA.firefox, headless]) {
      browser(ua);
      render(<Harness />);
      const show = vi.fn();
      picker().showPicker = show;
      expect(fireEvent.click(picker())).toBe(true);
      expect(show).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it('a 2-in-1 folded into tablet mode after render: the click still opens it (PR #60 review)', () => {
    pointer(true);
    chromium(true);
    render(<Harness />); // indicator hidden: the script is the opener…
    pointer(false); // …and stays so until the next render
    const show = vi.fn();
    picker().showPicker = show;
    fireEvent.click(picker());
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('Chromium on a touch screen: the indicator covers the input and opens it — no showPicker() (PR #60 review)', () => {
    pointer(false); // Windows tablet mode, ChromeOS
    chromium(true);
    render(<Harness />);
    const show = vi.fn();
    picker().showPicker = show;
    expect(picker().className).not.toContain('[&::-webkit-calendar-picker-indicator]:hidden');
    expect(picker().className).toContain('[&::-webkit-calendar-picker-indicator]:inset-0');
    fireEvent.click(picker());
    expect(show).not.toHaveBeenCalled(); // the browser's own open, once
  });

  it('a rejected wheel date (below min) is dropped when the picker closes (PR #60 review)', () => {
    function WithMin() {
      const [v, setV] = useState('2027-01-12');
      return <DateInput aria-label="Ngày" value={v} onChange={setV} min="2027-01-10" />;
    }
    render(<WithMin />);
    const text = screen.getByLabelText<HTMLInputElement>('Ngày');
    fireEvent.change(picker(), { target: { value: '2027-01-05' } });
    expect(text.value).toBe('05/01/2027'); // red while the wheel is open
    fireEvent.blur(picker()); // wheel closed: "Lưu" would not save 05/01 — so not shown
    expect(text.value).toBe('12/01/2027');
    expect(text.getAttribute('aria-invalid')).toBeNull();
    // …but never a silent undo: it says why (PR #60 review), until the next interaction
    expect(screen.getByRole('alert').textContent).toBe('Ngày phải từ 10/01/2027 trở đi');
    fireEvent.focus(picker());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a rejected wheel date (below min) is dropped when the picker opens again (PR #60 review)', () => {
    function WithMin() {
      const [v, setV] = useState('2027-01-12');
      return <DateInput aria-label="Ngày" value={v} onChange={setV} min="2027-01-10" />;
    }
    render(<WithMin />);
    const text = screen.getByLabelText<HTMLInputElement>('Ngày');
    fireEvent.change(picker(), { target: { value: '2027-01-05' } });
    expect(text.value).toBe('05/01/2027');
    expect(text.getAttribute('aria-invalid')).toBe('true');
    // reopening the wheel (picking the saved day again fires no change)
    fireEvent.focus(picker());
    expect(text.value).toBe('12/01/2027');
    expect(text.getAttribute('aria-invalid')).toBeNull();
  });

  it('a typed draft is not discarded by focusing the picker', () => {
    function WithMin() {
      const [v, setV] = useState('2027-01-12');
      return <DateInput aria-label="Ngày" value={v} onChange={setV} min="2027-01-10" />;
    }
    render(<WithMin />);
    const text = screen.getByLabelText<HTMLInputElement>('Ngày');
    fireEvent.change(picker(), { target: { value: '2027-01-05' } }); // rejected wheel date…
    fireEvent.change(text, { target: { value: '31/02/2026' } }); // …then the user types
    fireEvent.blur(text);
    fireEvent.focus(picker());
    expect(text.value).toBe('31/02/2026'); // still the user's own text, in red
  });

  it('Enter / Space on it open the picker (screen reader users) (PR #60 review)', () => {
    render(<Harness />);
    const show = vi.fn();
    picker().showPicker = show;
    expect(fireEvent.keyDown(picker(), { key: 'Enter' })).toBe(false);
    expect(fireEvent.keyDown(picker(), { key: ' ' })).toBe(false);
    expect(show).toHaveBeenCalledTimes(2);
    expect(fireEvent.keyDown(picker(), { key: '7' })).toBe(false);
    expect(show).toHaveBeenCalledTimes(2); // other keys: blocked, nothing opened
  });

  it('the 44 px picker never covers the typed text: a gap before the icon (PR #60 review)', () => {
    render(<Harness />);
    // tightest field padding is 6 px (px-1.5): 6 + 15 (icon) + 24 (ml-6) = 45 ≥ 44
    const icon = picker().parentElement!.querySelector('svg')!;
    expect(icon.getAttribute('class')).toContain('ml-6');
    expect(picker().className).toContain('w-11');
  });

  it('keys never edit the hidden date (focused after a click): Tab and Esc still work', () => {
    render(<Harness />);
    expect(fireEvent.keyDown(picker(), { key: '5' })).toBe(false);
    expect(fireEvent.keyDown(picker(), { key: 'ArrowUp' })).toBe(false);
    expect(fireEvent.keyDown(picker(), { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(picker(), { key: 'Escape' })).toBe(true);
    // browser shortcuts are not edits (PR #60 review)
    expect(fireEvent.keyDown(picker(), { key: 'f', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(picker(), { key: 'r', metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(picker(), { key: 'ArrowLeft', altKey: true })).toBe(true);
    expect(fireEvent.keyDown(picker(), { key: 'F5' })).toBe(true);
  });

  it('the wheel honours min like typing does — iOS ignores it (PR #60 review)', () => {
    function WithMin() {
      const [v, setV] = useState('2026-12-10');
      return (
        <>
          <DateInput aria-label="Ngày" value={v} onChange={setV} min="2026-12-10" />
          <output data-testid="iso">{v}</output>
        </>
      );
    }
    render(<WithMin />);
    fireEvent.change(picker(), { target: { value: '2026-12-05' } });
    expect(screen.getByTestId('iso').textContent).toBe('2026-12-10'); // not saved
    const text = screen.getByLabelText<HTMLInputElement>('Ngày');
    expect(text.value).toBe('05/12/2026'); // shown, in red
    expect(text.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(picker(), { target: { value: '2026-12-12' } });
    expect(screen.getByTestId('iso').textContent).toBe('2026-12-12');
  });

  it('a date picked on the wheel is saved and shown dd/mm/yyyy', () => {
    render(<Harness />);
    fireEvent.change(picker(), { target: { value: '2027-01-15' } });
    expect(screen.getByTestId('iso').textContent).toBe('2027-01-15');
    expect(screen.getByLabelText<HTMLInputElement>('Ngày').value).toBe('15/01/2027');
  });
});

describe('<DateInput> says why a typed date is refused (#71)', () => {
  const field = () => screen.getByLabelText<HTMLInputElement>('Ngày');

  it('a text that is not a date shows the format and points the field at it', () => {
    const onValidityChange = vi.fn();
    render(
      <DateInput
        id="d"
        aria-label="Ngày"
        value="2026-08-08"
        onChange={() => {}}
        onValidityChange={onValidityChange}
      />,
    );
    fireEvent.change(field(), { target: { value: 'ss' } });
    fireEvent.blur(field());
    const msg = screen.getByText('Ngày dạng dd/mm/yyyy (vd 14/12/2026)');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().getAttribute('aria-describedby')).toBe(msg.id);
    // Announced when it appears: focus has already left the field (review PR #75).
    expect(msg.getAttribute('role')).toBe('alert');
    expect(onValidityChange).toHaveBeenLastCalledWith(false);
  });

  it('a date before min says so, with the same wording as the picker note', () => {
    render(<DateInput aria-label="Ngày" value="2026-08-10" min="2026-08-09" onChange={() => {}} />);
    fireEvent.change(field(), { target: { value: '01/08/2026' } });
    fireEvent.blur(field());
    expect(screen.getByText('Ngày phải từ 09/08/2026 trở đi')).toBeDefined();
  });

  it('typing again hides the message; a valid date releases the guard and saves', () => {
    const onChange = vi.fn();
    const onValidityChange = vi.fn();
    render(
      <DateInput
        aria-label="Ngày"
        value="2026-08-08"
        onChange={onChange}
        onValidityChange={onValidityChange}
      />,
    );
    fireEvent.change(field(), { target: { value: 'ss' } });
    fireEvent.blur(field());
    fireEvent.change(field(), { target: { value: 'sss' } });
    expect(screen.queryByText(/Ngày dạng dd\/mm\/yyyy/)).toBeNull();
    fireEvent.change(field(), { target: { value: '14/12/2026' } });
    fireEvent.blur(field());
    expect(onChange).toHaveBeenLastCalledWith('2026-12-14');
    expect(onValidityChange).toHaveBeenLastCalledWith(true);
    expect(field().hasAttribute('aria-describedby')).toBe(false);
  });

  it('a new min that the typed date satisfies clears the error and the guard', () => {
    const onValidityChange = vi.fn();
    const { rerender } = render(
      <DateInput
        aria-label="Ngày"
        value="2026-08-08"
        min="2026-08-12"
        onChange={() => {}}
        onValidityChange={onValidityChange}
      />,
    );
    fireEvent.change(field(), { target: { value: '10/08/2026' } });
    fireEvent.blur(field());
    expect(screen.getByText('Ngày phải từ 12/08/2026 trở đi')).toBeDefined();
    rerender(
      <DateInput
        aria-label="Ngày"
        value="2026-08-08"
        min="2026-08-08"
        onChange={() => {}}
        onValidityChange={onValidityChange}
      />,
    );
    expect(screen.queryByText(/Ngày phải từ/)).toBeNull();
    expect(field().getAttribute('aria-invalid')).toBeNull();
    expect(onValidityChange).toHaveBeenLastCalledWith(true);
  });

  it('the typed date that becomes valid is also saved, not only unmarked', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DateInput aria-label="Ngày" value="2026-08-08" min="2026-08-12" onChange={onChange} />,
    );
    fireEvent.change(field(), { target: { value: '10/08/2026' } });
    fireEvent.blur(field());
    expect(onChange).not.toHaveBeenCalled();
    rerender(
      <DateInput aria-label="Ngày" value="2026-08-08" min="2026-08-08" onChange={onChange} />,
    );
    expect(onChange).toHaveBeenLastCalledWith('2026-08-10');
    expect(field().value).toBe('10/08/2026');
  });

  it('a picker date below min after a typing error releases the save guard', () => {
    const onValidityChange = vi.fn();
    const { container } = render(
      <DateInput
        aria-label="Ngày"
        value="2026-08-12"
        min="2026-08-10"
        onChange={() => {}}
        onValidityChange={onValidityChange}
      />,
    );
    fireEvent.change(field(), { target: { value: '99/99' } });
    fireEvent.blur(field());
    expect(onValidityChange).toHaveBeenLastCalledWith(false);
    const picker = container.querySelector<HTMLInputElement>('input[type="date"]')!;
    fireEvent.change(picker, { target: { value: '2026-08-01' } });
    fireEvent.blur(picker);
    expect(field().value).toBe('12/08/2026');
    expect(onValidityChange).toHaveBeenLastCalledWith(true);
  });

  it('clearing an optional date is valid', () => {
    const onValidityChange = vi.fn();
    render(
      <DateInput
        aria-label="Ngày"
        value="2026-08-08"
        allowEmpty
        onChange={() => {}}
        onValidityChange={onValidityChange}
      />,
    );
    fireEvent.change(field(), { target: { value: '' } });
    fireEvent.blur(field());
    expect(onValidityChange).toHaveBeenLastCalledWith(true);
  });
});
