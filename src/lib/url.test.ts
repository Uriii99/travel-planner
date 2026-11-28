import { describe, expect, it } from 'vitest';
import { safeHttpUrl } from './url';

describe('safeHttpUrl', () => {
  it('keeps http and https links', () => {
    expect(safeHttpUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(safeHttpUrl(' http://example.com ')).toBe('http://example.com/');
  });

  it('adds https to bare domains', () => {
    expect(safeHttpUrl('booking.com/hotel/x')).toBe('https://booking.com/hotel/x');
  });

  it('accepts a bare domain with a port', () => {
    expect(safeHttpUrl('myhotel.vn:8443/booking')).toBe('https://myhotel.vn:8443/booking');
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,hi',
    'file:///c:/x',
    'not a url',
    'localhost',
    '',
    undefined,
  ])('rejects %s', (input) => {
    expect(safeHttpUrl(input)).toBeNull();
  });
});
