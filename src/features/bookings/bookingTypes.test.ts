import { describe, expect, it } from 'vitest';
import { bookingWords } from './bookingTypes';

describe('bookingWords (issue #93)', () => {
  it('type "Khác" (other) uses neutral start/end labels, not transport words', () => {
    const w = bookingWords('other');
    expect(w.start).toBe('Bắt đầu');
    expect(w.end).toBe('Kết thúc');
    expect(w.place).toBe('Địa điểm');
    expect(w.code).toBe('Mã đặt chỗ');
    expect(w.cost).toBe('Giá');
  });

  it('transport types keep "Khởi hành" / "Đến nơi" (no regression)', () => {
    for (const t of ['flight', 'train', 'bus']) {
      expect(bookingWords(t).start, t).toBe('Khởi hành');
      expect(bookingWords(t).end, t).toBe('Đến nơi');
    }
  });

  it('hotel and rental keep their own wording', () => {
    expect(bookingWords('hotel')).toMatchObject({ start: 'Nhận phòng', end: 'Trả phòng' });
    expect(bookingWords('rental')).toMatchObject({ start: 'Nhận xe', end: 'Trả xe' });
  });

  it('an unknown type (from a newer app version) gets the neutral labels too', () => {
    expect(bookingWords('camera')).toMatchObject({ start: 'Bắt đầu', end: 'Kết thúc' });
  });
});
