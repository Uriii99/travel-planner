// @vitest-environment jsdom
/** Fix #23 layer 2: reload exactly once on a chunk failure, then explain instead of looping. */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Mod = typeof import('./chunkReload');
// Module state (`recovering`) is per page load — a fresh module per test mimics that.
async function fresh(): Promise<Mod> {
  vi.resetModules();
  return import('./chunkReload');
}

function deps(over: Partial<import('./chunkReload').RecoverDeps> = {}) {
  const store = new Map<string, string>();
  return {
    store,
    deps: {
      storage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
      online: () => true,
      reload: vi.fn(),
      activateWaiting: vi.fn(async () => {}),
      ...over,
    },
  };
}

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('recoverFromChunkError', () => {
  it('no flag yet: sets the flag BEFORE reloading, activates a waiting worker, reloads', async () => {
    const m = await fresh();
    const order: string[] = [];
    const { store, deps: d } = deps({
      activateWaiting: vi.fn(async () => {
        order.push(`activate:${store.has(m.RELOAD_FLAG)}`);
      }),
      reload: vi.fn(() => order.push(`reload:${store.has(m.RELOAD_FLAG)}`)),
    });
    expect(await m.recoverFromChunkError(d)).toBe('reloading');
    expect(order).toEqual(['activate:true', 'reload:true']);
    expect(m.isRecovering()).toBe(true);
  });

  it('flag already set (the reload did not help): no second reload', async () => {
    const m = await fresh();
    const { store, deps: d } = deps();
    store.set(m.RELOAD_FLAG, '1');
    expect(await m.recoverFromChunkError(d)).toBe('gave-up');
    expect(d.reload).not.toHaveBeenCalled();
    expect(d.activateWaiting).not.toHaveBeenCalled();
  });

  it('two failures in the same load reload only once', async () => {
    const m = await fresh();
    const { deps: d } = deps();
    const results = await Promise.all([m.recoverFromChunkError(d), m.recoverFromChunkError(d)]);
    expect(d.reload).toHaveBeenCalledTimes(1);
    // The second one is part of the same recovery — not "the reload did not help"
    // (review PR #23: it used to report 'gave-up' → a wrong "Tải không được" toast).
    expect(results).toEqual(['reloading', 'reloading']);
  });

  it('no storage that survives a reload (private mode): never reloads, explains instead', async () => {
    const m = await fresh();
    const { deps: d } = deps({ persistent: false });
    expect(await m.recoverFromChunkError(d)).toBe('gave-up');
    expect(d.reload).not.toHaveBeenCalled();
  });

  it('offline: no reload and no flag (the reload could not fetch anything newer)', async () => {
    const m = await fresh();
    const { store, deps: d } = deps({ online: () => false });
    expect(await m.recoverFromChunkError(d)).toBe('offline');
    expect(d.reload).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it('markBootOk clears the flag so a later failure may reload once again', async () => {
    const m = await fresh();
    const { store, deps: d } = deps();
    await m.recoverFromChunkError(d);
    m.markBootOk(d.storage);
    expect(store.has(m.RELOAD_FLAG)).toBe(false);
  });

  it('recognises chunk-load errors of Chrome, Safari and Firefox', async () => {
    const m = await fresh();
    expect(
      m.isChunkError(new TypeError('Failed to fetch dynamically imported module: /a.js')),
    ).toBe(true);
    expect(m.isChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(m.isChunkError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(m.isChunkError(new Error('Unable to preload CSS for /assets/x.css'))).toBe(true);
    expect(m.isChunkError(new Error('Cannot read properties of undefined'))).toBe(false);
  });
});

describe('<AppErrorBoundary>', () => {
  const Boom = ({ error }: { error: Error }) => {
    throw error;
  };
  const chunkError = new TypeError('Failed to fetch dynamically imported module: /assets/x.js');

  async function boundary() {
    vi.resetModules();
    const m = await import('./chunkReload');
    const { AppErrorBoundary } = await import('../components/AppErrorBoundary');
    return { m, AppErrorBoundary };
  }
  // React logs caught render errors; keep the test output readable.
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));

  it('clears the flag once the app has run stably (mount succeeded)', async () => {
    vi.useFakeTimers();
    const { m, AppErrorBoundary } = await boundary();
    sessionStorage.setItem(m.RELOAD_FLAG, '1');
    render(
      <AppErrorBoundary>
        <p>App chạy</p>
      </AppErrorBoundary>,
    );
    expect(sessionStorage.getItem(m.RELOAD_FLAG)).toBe('1'); // not before STABLE_MS
    act(() => {
      vi.advanceTimersByTime(m.STABLE_MS);
    });
    expect(sessionStorage.getItem(m.RELOAD_FLAG)).toBeNull();
  });

  it('a chunk failure after the one reload: message instead of a blank page, flag kept', async () => {
    vi.useFakeTimers();
    const { m, AppErrorBoundary } = await boundary();
    sessionStorage.setItem(m.RELOAD_FLAG, '1');
    render(
      <AppErrorBoundary>
        <Boom error={chunkError} />
      </AppErrorBoundary>,
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Tải không được — thử đóng và mở lại app.',
    );
    act(() => {
      vi.advanceTimersByTime(m.STABLE_MS);
    });
    expect(sessionStorage.getItem(m.RELOAD_FLAG)).toBe('1'); // no loop
  });

  it('while the one-time reload is under way it says so', async () => {
    const { m, AppErrorBoundary } = await boundary();
    void m.recoverFromChunkError({
      storage: sessionStorage,
      online: () => true,
      reload: () => {},
      activateWaiting: () => new Promise(() => {}), // still activating
    });
    render(
      <AppErrorBoundary>
        <Boom error={chunkError} />
      </AppErrorBoundary>,
    );
    expect(screen.getByText('Đang tải lại bản mới…')).toBeDefined();
  });

  it('any other render error is explained too, with a reload button', async () => {
    const { AppErrorBoundary } = await boundary();
    render(
      <AppErrorBoundary>
        <Boom error={new Error('boom')} />
      </AppErrorBoundary>,
    );
    expect(screen.getByText('Có lỗi khi hiển thị — thử tải lại.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeDefined();
  });
});
