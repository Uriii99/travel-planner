// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Toaster } from './Toaster';
import { showToast, useToast } from '../store/toast';

afterEach(() => {
  cleanup();
  useToast.setState({ toast: null, updateBar: false });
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

describe('#102 · toast sits at the bottom edge on screens without the tab bar', () => {
  it('on the trips list (atEdge) the toast is 12 px above the edge plus the Home-indicator inset', () => {
    showToast('Đã cập nhật lên bản mới', () => {});
    render(<Toaster atEdge />);
    const box = screen.getByRole('status');
    expect(box.className).toContain('bottom-[calc(0.75rem+env(safe-area-inset-bottom))]');
    expect(box.className).not.toContain('8.5rem');
  });

  it('on the trips list the toast lifts above the update bar while it is up', () => {
    useToast.setState({ updateBar: true });
    showToast('Đã nhân bản “Chuyến dài tên rất dài”.', () => {});
    render(<Toaster atEdge />);
    const box = screen.getByRole('status');
    expect(box.className).toContain('bottom-[calc(10.75rem+env(safe-area-inset-bottom))]');
    expect(box.className).not.toContain('calc(0.75rem');
  });

  it('at 320 px wide the toast lifts higher while the update bar is up (4-line bar)', () => {
    useToast.setState({ updateBar: true });
    showToast('Đã nhân bản “Màn thấp”.', () => {});
    render(<Toaster atEdge />);
    expect(screen.getByRole('status').className).toContain(
      '[@media(max-width:320px)]:bottom-[calc(13.5rem+env(safe-area-inset-bottom))]',
    );
  });

  it('on desktop the toast lifts above the update bar while it is up (same spot otherwise)', () => {
    useToast.setState({ updateBar: true });
    showToast('Đã nhân bản “Chuyến”.', () => {});
    const { unmount } = render(<Toaster atEdge />);
    expect(screen.getByRole('status').className).toContain('lg:bottom-24');
    unmount();
    useToast.setState({ updateBar: false });
    render(<Toaster atEdge />);
    expect(screen.getByRole('status').className).toContain('lg:bottom-6');
  });

  it('on the trip screen the toast also lifts above the update bar while it is up', () => {
    useToast.setState({ updateBar: true });
    showToast('Đã xóa “Đi bộ quanh hồ”', () => {});
    render(<Toaster />);
    expect(screen.getByRole('status').className).toContain(
      'bottom-[calc(10.75rem+env(safe-area-inset-bottom))]',
    );
  });

  it('the toast action, undo and close buttons are at least 44 px high (touch target)', () => {
    showToast('Đã xóa “Bay SGN → PQC”', () => {}, { label: 'Sửa', onClick: () => {} });
    render(<Toaster />);
    for (const name of ['Sửa', 'Hoàn tác', 'Đóng thông báo']) {
      expect(screen.getByRole('button', { name }).className).toContain('min-h-11');
    }
  });

  it('on the trip screen the toast keeps its place above the tab bar and the + button', () => {
    showToast('Đã gửi, cảm ơn bạn!', () => {});
    render(<Toaster />);
    const box = screen.getByRole('status');
    expect(box.className).toContain('bottom-[calc(8.5rem+env(safe-area-inset-bottom))]');
    expect(box.className).not.toContain('0.75rem');
  });
});
