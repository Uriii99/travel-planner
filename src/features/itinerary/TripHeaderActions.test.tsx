// @vitest-environment jsdom
/**
 * Issue #94 (mockup itinerary-export-icon §3b–§5): the import/export controls in the trip
 * header. From lg up, two labelled buttons; under lg, one menu button whose menu holds
 * "Nhập lịch trình" and "Xuất Excel". CSS decides which one shows, so both are in the DOM.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TripHeaderActions } from './TripHeaderActions';

afterEach(cleanup);

function setup(exporting = false) {
  const onImport = vi.fn();
  const onExport = vi.fn();
  render(<TripHeaderActions exporting={exporting} onImport={onImport} onExport={onExport} />);
  return {
    onImport,
    onExport,
    trigger: screen.getByRole('button', { name: 'Nhập / Xuất lịch trình' }),
  };
}

describe('TripHeaderActions (issue #94)', () => {
  it('from lg up: a labelled "Nhập" and "Xuất Excel" button', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Nhập lịch trình' }).textContent).toContain('Nhập');
    // Named by its visible text (label in name), the long wording stays in the tooltip.
    const exp = screen.getByRole('button', { name: 'Xuất Excel' });
    expect(exp.getAttribute('title')).toBe('Xuất lịch trình (Excel)');
  });

  it('under lg: one menu button, closed by default, announced as a menu button', () => {
    const { trigger } = setup();
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('the menu lists "Nhập lịch trình" and "Xuất Excel"; choosing one runs it and closes the menu', () => {
    const { trigger, onExport, onImport } = setup();
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = screen.getByRole('menu');
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Xuất Excel/ }));
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.click(
      within(screen.getByRole('menu')).getByRole('menuitem', { name: /Nhập lịch trình/ }),
    );
    expect(onImport).toHaveBeenCalledTimes(1);
  });

  it('choosing an item gives focus back to the trigger (PR #96 review)', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    const item = within(screen.getByRole('menu')).getByRole('menuitem', { name: /Xuất Excel/ });
    item.focus();
    fireEvent.click(item);
    expect(document.activeElement).toBe(trigger);
  });

  it('Escape closes the menu and gives focus back to the trigger', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('while exporting: busy, the labels say "Đang tạo…", and the export cannot be started again', () => {
    const { trigger } = setup(true);
    const exp = screen.getByRole('button', { name: 'Đang tạo…' });
    expect(exp.getAttribute('aria-busy')).toBe('true');
    expect(exp.hasAttribute('disabled')).toBe(true);
    expect(exp.textContent).toContain('Đang tạo…');
    expect(trigger.getAttribute('aria-busy')).toBe('true');
    // The menu closes on "Xuất Excel", so the trigger itself spins (PR #96 review).
    expect(trigger.querySelector('svg')?.getAttribute('class')).toContain('animate-spin');
    fireEvent.click(trigger);
    const item = within(screen.getByRole('menu')).getByRole('menuitem', { name: /Đang tạo/ });
    expect(item.hasAttribute('disabled')).toBe(true);
  });
});
