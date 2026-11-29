/**
 * Import parser worker: file bytes / pasted text in, raw SourceResult out. Runs every
 * reader off the main thread so a large workbook never freezes the UI. Built by Vite as
 * a same-origin module worker (CSP `worker-src 'self'`); it never spawns other workers.
 */
import { ImportError, parseSource, type ImportJob } from './sources';

// The app tsconfig uses the DOM lib (the WebWorker lib conflicts with it): type just
// the two members of the worker global this file touches.
const ctx = self as unknown as {
  postMessage(message: unknown): void;
  onmessage: ((e: MessageEvent<ImportJob>) => void) | null;
};

ctx.onmessage = (e) => {
  try {
    ctx.postMessage({ ok: true, result: parseSource(e.data) });
  } catch (err) {
    ctx.postMessage({
      ok: false,
      error: err instanceof ImportError ? err.message : 'Không đọc được nội dung này.',
    });
  }
};
