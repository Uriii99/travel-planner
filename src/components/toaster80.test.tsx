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
    // Reading and Tab order unchanged: message, action, undo, close.
    const order = Array.from(box.querySelectorAll('button')).map(
      (b) => b.textContent || b.getAttribute('aria-label'),
    );
    expect(order).toEqual(['Sửa', 'Hoàn tác', 'Đóng thông báo']);
  });

  it('a toast with one action keeps the original layout (no flex-wrap)', () => {
    showToast('Đã xóa “Bay SGN → PQC”', () => {});
    render(<Toaster />);
    const box = screen.getByRole('status');
    expect(box.className).not.toContain('flex-wrap');
    expect(screen.getByRole('button', { name: 'Hoàn tác' }).parentElement).toBe(box);
  });
});
