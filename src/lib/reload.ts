/** Full page reload — one seam so tests can observe it (jsdom's location is unforgeable). */
export function reloadPage(): void {
  window.location.reload();
}
