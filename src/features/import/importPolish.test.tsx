// @vitest-environment jsdom
/**
 * GĐ 6 comprehensive polish, group C — the import flow: coordinate chip only where a place
 * is meant (B13), a row changed under a filter stays listed (B15), going back from ③ keeps
 * or asks before dropping the edits (B10), and a half-typed cost survives the table ↔ cards
 * switch (B14). All data invented. Parsing runs inline (no Worker in jsdom).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ImportRow } from '../../lib/import/types';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubPointerEvent } from '../../test/jsdom';
import { PreviewCards } from './PreviewCards';

beforeEach(() => {
  stubMatchMedia(false); // phone
  stubDialog();
  stubPointerEvent();
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(cleanup);

const row = (over: Partial<ImportRow> & { key: string; title: string }): ImportRow => ({
  include: true,
  category: 'sight',
  warnings: [],
  date: '2027-03-10',
  ...over,
});

describe('B13 · coordinate chip only for a place name or a Maps link', () => {
  const card = (title: string) =>
    screen.getAllByTestId('preview-card').find((c) => c.textContent?.includes(title))!;

  it('a booking page link alone: no "chưa có tọa độ" (nothing to fix there)', () => {
    render(
      <PreviewCards
        startDate="2027-03-10"
        onChange={() => {}}
        rows={[
          row({ key: 'a', title: 'Khách sạn', link: 'https://booking.example/hotel/123' }),
          row({ key: 'b', title: 'Chợ đêm', placeText: 'Chợ đêm Đà Lạt' }),
          row({ key: 'c', title: 'Hồ', link: 'https://www.google.com/maps/place/Ho+Xuan+Huong' }),
          row({
            key: 'd',
            title: 'Đồi chè',
            place: { name: 'Đồi chè Cầu Đất', lat: 11.9, lng: 108.5 },
          }),
        ]}
      />,
    );
    expect(card('Khách sạn').textContent).not.toMatch(/tọa độ/);
    expect(card('Chợ đêm').textContent).toContain('chưa có tọa độ');
    expect(card('Hồ').textContent).toContain('link Maps, chưa tọa độ');
    expect(card('Đồi chè').textContent).toContain('có tọa độ');
  });
});
