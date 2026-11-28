function parseHttp(candidate: string): string | null {
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** The URL normalised if it is http(s), else null — never put other schemes in an href. */
export function safeHttpUrl(input: string | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  // A real scheme ("https:", "javascript:") is followed by "//" or has no dot before the
  // colon; "myhotel.vn:8443/x" is a bare host with a port, so it gets https:// added.
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(trimmed)?.[1];
  const hasScheme = !!scheme && (trimmed.startsWith(`${scheme}://`) || !scheme.includes('.'));
  return parseHttp(hasScheme ? trimmed : `https://${trimmed}`);
}
