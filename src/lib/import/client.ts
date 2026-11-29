import type { ImportJob } from './sources';
import { IMPORT_LIMITS, type SourceResult } from './types';

export type ParseOutcome = { ok: true; result: SourceResult } | { ok: false; error: string };

/**
 * Parse in the import worker, with a timeout and a cancel handle (terminates the worker).
 * Without Worker support (tests, very old browsers) the readers run inline.
 */
export function parseInWorker(
  job: ImportJob,
  timeoutMs: number = IMPORT_LIMITS.parseMs,
): { promise: Promise<ParseOutcome>; cancel: () => void } {
  if (typeof Worker === 'undefined') {
    const promise = import('./sources').then(({ parseSource, ImportError }) => {
      try {
        return { ok: true as const, result: parseSource(job) };
      } catch (err) {
        return {
          ok: false as const,
          error: err instanceof ImportError ? err.message : 'Không đọc được nội dung này.',
        };
      }
    });
    return { promise, cancel: () => {} };
  }

  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  let settle: (o: ParseOutcome) => void = () => {};
  const promise = new Promise<ParseOutcome>((resolve) => {
    settle = (o) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(o);
    };
  });
  const timer = setTimeout(
    () => settle({ ok: false, error: 'Đọc file quá lâu — thử file nhỏ hơn hoặc dán nội dung.' }),
    timeoutMs,
  );
  worker.onmessage = (e: MessageEvent<ParseOutcome>) => settle(e.data);
  worker.onerror = () => settle({ ok: false, error: 'Không đọc được nội dung này.' });
  if (job.kind === 'file') worker.postMessage(job, [job.bytes.buffer as ArrayBuffer]);
  else worker.postMessage(job);
  return { promise, cancel: () => settle({ ok: false, error: 'Đã hủy.' }) };
}
