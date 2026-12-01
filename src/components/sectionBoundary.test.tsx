// @vitest-environment jsdom
/** Review PR #23: a map chunk that cannot load only breaks the map box, not the app. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadPage } from '../lib/reload';
import { SectionBoundary } from './SectionBoundary';

vi.mock('../lib/reload', () => ({ reloadPage: vi.fn() }));

const Boom = () => {
  throw new TypeError('Failed to fetch dynamically imported module: /assets/TripMap-x.js');
};

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('<SectionBoundary>', () => {
  it('only the failing box shows a message; the rest of the screen stays', () => {
    render(
      <>
        <p>Lịch trình ngày 1</p>
        <SectionBoundary label="bản đồ">
          <Boom />
        </SectionBoundary>
      </>,
    );
    expect(screen.getByText('Lịch trình ngày 1')).toBeDefined();
    expect(screen.getByText('Không tải được bản đồ.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it('renders its children when nothing fails', () => {
    render(
      <SectionBoundary label="bản đồ">
        <p>Bản đồ</p>
      </SectionBoundary>,
    );
    expect(screen.getByText('Bản đồ')).toBeDefined();
  });
});
