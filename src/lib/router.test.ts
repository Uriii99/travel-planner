import { describe, expect, it } from 'vitest';
import { matchRoute, tripPath } from './router';

describe('matchRoute', () => {
  it('matches the trip list', () => {
    expect(matchRoute('/')).toEqual({ name: 'trips' });
    expect(matchRoute('')).toEqual({ name: 'trips' });
  });

  it('matches a trip with or without trailing slash', () => {
    expect(matchRoute('/trip/abc-123')).toEqual({ name: 'trip', id: 'abc-123' });
    expect(matchRoute('/trip/abc-123/')).toEqual({ name: 'trip', id: 'abc-123' });
  });

  it('round-trips ids through tripPath', () => {
    expect(matchRoute(tripPath('a b/c'))).toEqual({ name: 'trip', id: 'a b/c' });
  });

  it.each(['/trip', '/trip/', '/trip/a/b', '/foo', '/trip/%E0%A4'])('rejects %s', (path) => {
    expect(matchRoute(path)).toEqual({ name: 'notFound' });
  });
});
