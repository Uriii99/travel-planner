/**
 * Version of the trip data this build can draw. Every request carries it as
 * `x-data-version`. Release rule: a release that adds a value an older build cannot read
 * (a booking type, an expense category) raises DATA_VERSION and MIN_CLIENT_DATA_VERSION
 * together. The same goes for a field an older build would drop on sync (a booking's
 * payment, #79 → 2; a place's pin, PR #96 → 3). The Worker answers trip calls from older builds with 426; the app then asks
 * the user to update instead of crashing on the new value (issue #74).
 */
export const DATA_VERSION = 3;
export const MIN_CLIENT_DATA_VERSION = 3;
