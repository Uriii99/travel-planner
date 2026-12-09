/**
 * Version of the trip data this build can draw. Every request carries it as
 * `x-data-version`. Release rule: a release that adds a value an older build cannot read
 * (a booking type, an expense category) raises DATA_VERSION and MIN_CLIENT_DATA_VERSION
 * together. The Worker answers trip calls from older builds with 426; the app then asks
 * the user to update instead of crashing on the new value (issue #74).
 */
export const DATA_VERSION = 1;
export const MIN_CLIENT_DATA_VERSION = 1;
