/**
 * File name safe on every OS: Vietnamese diacritics folded to ASCII (đ → d), anything
 * outside [a-z0-9-] collapsed to "-". The old `[^\w]` filter dropped every accented
 * letter ("Đà Lạt" → " Lt").
 */
export function safeFilename(name: string, fallback = 'chuyen-di'): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || fallback;
}

/** Trigger a client-side download. Revoking the object URL is deferred: revoking right
 * after click() cancels the download in Safari/Firefox. */
export function downloadText(filename: string, text: string, mime: string): void {
  downloadFile(filename, new TextEncoder().encode(text), mime);
}

/** Same as downloadText, for binary files (e.g. an .xlsx). */
export function downloadFile(filename: string, data: Uint8Array, mime: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
