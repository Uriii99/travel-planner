/** The release this device last opened — per device, not per account. */
export const SEEN_VERSION_KEY = 'travel-planner:seen-version';

/**
 * After "Tải lại" lands on a new build the page just reloads: say it worked. Returns the
 * note to show once, or null — on a "dev" build, on the first run here (an install is not
 * an update), when the release did not change and on a rollback to an older tag (not an
 * update either). Records the current release either way.
 */
export function updatedNote(version: string): string | null {
  if (version === 'dev') return null;
  try {
    const seen = localStorage.getItem(SEEN_VERSION_KEY);
    if (seen === version) return null;
    localStorage.setItem(SEEN_VERSION_KEY, version);
    return seen !== null && isNewer(version, seen) ? `Đã cập nhật lên ${version}` : null;
  } catch {
    return null; // Private mode: no note, nothing else breaks.
  }
}

/** "v0.10" > "v0.9.3": compared number by number, a missing patch counts as 0. */
function isNewer(version: string, than: string): boolean {
  const a = version.slice(1).split('.').map(Number);
  const b = than.slice(1).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return false;
}
