/** The release this device last opened — per device, not per account. */
export const SEEN_VERSION_KEY = 'travel-planner:seen-version';

/**
 * After "Tải lại" lands on a new build the page just reloads: say it worked. Returns the
 * note to show once, or null — on a "dev" build, on the first run here (an install is not
 * an update) and when the release did not change. Records the current release either way.
 */
export function updatedNote(version: string): string | null {
  if (version === 'dev') return null;
  try {
    const seen = localStorage.getItem(SEEN_VERSION_KEY);
    if (seen === version) return null;
    localStorage.setItem(SEEN_VERSION_KEY, version);
    return seen === null ? null : `Đã cập nhật lên ${version}`;
  } catch {
    return null; // Private mode: no note, nothing else breaks.
  }
}
