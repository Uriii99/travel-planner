// @vitest-environment jsdom
/**
 * Template list race (PR #9 review): a GET that started before a save must not overwrite
 * the list the save produced.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChecklistTemplate } from '../types/templateSchema';

let resolveList: ((v: { templates: ChecklistTemplate[] }) => void) | null = null;

vi.mock('../lib/api', () => ({
  ApiError: class extends Error {},
  isNetworkError: (e: unknown) => e instanceof TypeError,
  api: {
    listTemplates: vi.fn(
      () =>
        new Promise((res) => {
          resolveList = res;
        }),
    ),
    putTemplate: vi.fn(async () => ({ ok: true })),
    deleteTemplate: vi.fn(async () => ({ ok: true })),
  },
}));

const idb = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (k: string) => idb.get(k)),
  set: vi.fn(async (k: string, v: unknown) => void idb.set(k, v)),
}));

const tpl = (id: string, name = id): ChecklistTemplate => ({ id, name, items: [{ text: 'x' }] });
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('templates store', () => {
  beforeEach(() => {
    vi.resetModules();
    idb.clear();
    resolveList = null;
  });

  it('a slow load that started before a save does not erase the saved template', async () => {
    const t = await import('./templates');
    const loading = t.loadTemplates();
    await tick(); // the GET is now in flight
    await t.saveTemplate(tpl('new'));
    resolveList!({ templates: [tpl('old')] }); // stale server snapshot (before the save)
    await loading;
    expect(t.useTemplates.getState().templates.map((x) => x.id)).toEqual(['new']);
  });

  it('a load with no write in between applies normally and leaves the cache mode', async () => {
    const t = await import('./templates');
    const loading = t.loadTemplates();
    await tick();
    resolveList!({ templates: [tpl('a'), tpl('b')] });
    await loading;
    expect(t.useTemplates.getState().templates.map((x) => x.id)).toEqual(['a', 'b']);
    expect(t.useTemplates.getState().fromCache).toBe(false);
  });

  it('removing a template while a load is in flight keeps it removed', async () => {
    const t = await import('./templates');
    t.useTemplates.setState({ templates: [tpl('keep'), tpl('drop')], fromCache: false });
    const loading = t.loadTemplates();
    await tick();
    await t.removeTemplate('drop');
    resolveList!({ templates: [tpl('keep'), tpl('drop')] });
    await loading;
    expect(t.useTemplates.getState().templates.map((x) => x.id)).toEqual(['keep']);
  });
});
