import { describe, expect, it } from 'vitest';
import { APP_VERSION, formatVersion } from './version';

describe('formatVersion', () => {
  it('shows the release tag the deploy built', () => {
    expect(formatVersion('v0.7')).toBe('v0.7');
    expect(formatVersion('v0.7.1')).toBe('v0.7.1');
  });

  it('falls back to "dev" without a release tag', () => {
    expect(formatVersion(undefined)).toBe('dev');
    expect(formatVersion('')).toBe('dev');
    // CI on a branch / release.yml context: a ref name that is not a tag.
    expect(formatVersion('main')).toBe('dev');
    expect(formatVersion('fix-version-display')).toBe('dev');
    expect(formatVersion('v0.7-rc1')).toBe('dev');
  });

  // Holds because vitest.config.ts does NOT merge vite.config.ts (whose `define` injects
  // RELEASE). deploy.yml runs `npm run check` with RELEASE set: merging the configs would
  // turn this red in the deploy job and block the release (review PR #27). UI tests
  // compare with APP_VERSION instead of a literal "dev".
  it('is "dev" in tests (no RELEASE at build)', () => {
    expect(APP_VERSION).toBe('dev');
  });
});
