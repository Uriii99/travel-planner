// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEEN_VERSION_KEY, updatedNote } from './updatedNote';

describe('updatedNote', () => {
  beforeEach(() => localStorage.clear());

  it('says nothing on the first run here, and records the release', () => {
    expect(updatedNote('v0.9.2')).toBeNull();
    expect(localStorage.getItem(SEEN_VERSION_KEY)).toBe('v0.9.2');
  });

  it('names the new release once after an update', () => {
    localStorage.setItem(SEEN_VERSION_KEY, 'v0.9.1');
    expect(updatedNote('v0.9.2')).toBe('Đã cập nhật lên v0.9.2');
    expect(updatedNote('v0.9.2')).toBeNull();
  });

  it('compares releases as numbers, not text', () => {
    localStorage.setItem(SEEN_VERSION_KEY, 'v0.9.3');
    expect(updatedNote('v0.10')).toBe('Đã cập nhật lên v0.10');
  });

  it('says nothing on a rollback to an older release, but records it', () => {
    localStorage.setItem(SEEN_VERSION_KEY, 'v0.9.2');
    expect(updatedNote('v0.9.1')).toBeNull();
    expect(localStorage.getItem(SEEN_VERSION_KEY)).toBe('v0.9.1');
    // Deploying the newer tag again is an update once more.
    expect(updatedNote('v0.9.2')).toBe('Đã cập nhật lên v0.9.2');
  });

  it('ignores dev builds and leaves the recorded release alone', () => {
    localStorage.setItem(SEEN_VERSION_KEY, 'v0.9.1');
    expect(updatedNote('dev')).toBeNull();
    expect(localStorage.getItem(SEEN_VERSION_KEY)).toBe('v0.9.1');
  });

  it('says nothing when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('private mode');
    });
    expect(updatedNote('v0.9.2')).toBeNull();
    spy.mockRestore();
  });
});
