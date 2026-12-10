// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Toaster } from './Toaster';
import { showToast, useToast } from '../store/toast';

afterEach(() => {
  cleanup();
  useToast.setState({ toast: null });
});

describe('#80 · toast with two actions wraps its buttons onto their own row', () => {
  it('a toast with "Sửa" and "Hoàn tác" uses flex-wrap and a full-width button row', () => {
    showToast('Đã ghi chi 900.000đ', () => {}, { label: 'Sửa', onClick: () => {} });
    render(<Toaster />);
    const box = screen.getByRole('status');
    expect(box.className).toContain('flex-wrap');
    const row = screen.getByRole('button', { name: 'Sửa' }).parentElement!;
    expect(row.className).toContain('w-full');
    expect(row.contains(screen.getByRole('button', { name: 'Hoàn tác' }))).toBe(true);
    // Tab and reading order follow what is seen (review PR #82): message and ✕ on row 1,
    // then the two buttons on row 2.
    const order = Array.from(box.querySelectorAll('button')).map(
      (b) => b.textContent || b.getAttribute('aria-label'),
    );
    expect(order).toEqual(['Đóng thông báo', 'Sửa', 'Hoàn tác']);
  });

  it('a toast with one action keeps the original layout (no flex-wrap)', () => {
    showToast('Đã xóa “Bay SGN → PQC”', () => {});
    render(<Toaster />);
    const box = screen.getByRole('status');
    expect(box.className).not.toContain('flex-wrap');
    expect(screen.getByRole('button', { name: 'Hoàn tác' }).parentElement!.className).toContain(
      'contents',
    );
  });
});

describe('#81 · toast uses the brand colour and a visible keyboard focus ring', () => {
  it('the toast background is brand-800, not slate-900', () => {
    showToast('Đã xóa “Bay SGN → PQC”', () => {});
    render(<Toaster />);
    const box = screen.getByRole('status');
    expect(box.className).toContain('bg-brand-800');
    expect(box.className).not.toContain('bg-slate-900');
  });

  it('toast buttons show a focus ring in brand-200 instead of the browser default', () => {
    showToast('Đã xóa “Bay SGN → PQC”', () => {});
    render(<Toaster />);
    const undo = screen.getByRole('button', { name: 'Hoàn tác' });
    expect(undo.className).toContain('focus-visible:ring-brand-200');
    expect(undo.className).toContain('outline-none');
  });
});
