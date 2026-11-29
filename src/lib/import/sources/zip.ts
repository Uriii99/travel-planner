import { Unzip, UnzipInflate, type UnzipFile } from 'fflate';
import { IMPORT_LIMITS } from '../types';

export class ImportError extends Error {}

const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/**
 * Read selected entries of a .zip (.xlsx/.docx) **synchronously** with a hard cap on
 * the bytes actually inflated — the sizes in zip headers can lie, so they are not
 * trusted. Synchronous on purpose: fflate's async API spawns `blob:` workers, which
 * the CSP (`worker-src 'self'`) forbids; we already run inside our own worker.
 */
export function readZipEntries(
  bytes: Uint8Array,
  want: (name: string) => boolean,
  maxTotal: number = IMPORT_LIMITS.unzippedBytes,
): Map<string, Uint8Array> {
  if (!isZip(bytes)) throw new ImportError('File không đúng định dạng (không phải file Office).');
  const out = new Map<string, Uint8Array>();
  let total = 0;
  let failure: ImportError | null = null;

  const unzip = new Unzip((file: UnzipFile) => {
    if (failure || !want(file.name)) return;
    const chunks: Uint8Array[] = [];
    file.ondata = (err, chunk, final) => {
      if (failure) return;
      if (err) {
        failure = new ImportError('File bị hỏng, không giải nén được.');
        return;
      }
      total += chunk.length;
      if (total > maxTotal) {
        failure = new ImportError('Nội dung file sau giải nén quá lớn — có thể là file độc hại.');
        file.terminate();
        return;
      }
      chunks.push(chunk);
      if (final) out.set(file.name, concat(chunks));
    };
    file.start();
  });
  unzip.register(UnzipInflate); // sync inflater — never the worker-based one
  try {
    unzip.push(bytes, true);
  } catch {
    throw new ImportError('File bị hỏng, không giải nén được.');
  }
  if (failure) throw failure;
  return out;
}

function concat(chunks: Uint8Array[]): Uint8Array {
  if (chunks.length === 1) return chunks[0]!;
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** UTF-8 → NFC string (some editors, e.g. on macOS, store decomposed Vietnamese). */
export const utf8 = (b: Uint8Array) => new TextDecoder('utf-8').decode(b).normalize('NFC');
