import { get, set } from 'idb-keyval';
import { create } from 'zustand';
import { api, ApiError, isNetworkError } from '../lib/api';
import { localDataWiped, storageKey } from '../lib/userKey';
import type { ChecklistTemplate } from '../types/templateSchema';

/**
 * Checklist templates (GĐ4). The server (D1, per user) is the source of truth so a
 * template saved on the laptop shows up on the phone; the last list is cached in this
 * user's IndexedDB namespace so templates can still be APPLIED offline. Saving/deleting
 * needs the network — a template is a convenience, not trip data, so it does not get its
 * own offline queue; the UI says so instead of failing silently.
 */
const CACHE_KEY = storageKey('travel-planner:templates');

type TemplatesState = {
  templates: ChecklistTemplate[];
  /** The list shown came from the local cache (server not reached this session). */
  fromCache: boolean;
};

export const useTemplates = create<TemplatesState>()(() => ({ templates: [], fromCache: true }));

/**
 * Bumped by every local write. A load that started before a write must not apply its
 * (older) result afterwards — otherwise a slow GET erases the template just saved.
 */
let writeGen = 0;

const store = (templates: ChecklistTemplate[], fromCache: boolean) => {
  useTemplates.setState({ templates, fromCache });
  if (!fromCache && !localDataWiped()) void set(CACHE_KEY, templates).catch(() => {});
};

export async function loadTemplates(): Promise<void> {
  const gen = writeGen;
  const cached = await get<ChecklistTemplate[]>(CACHE_KEY).catch(() => undefined);
  if (cached && gen === writeGen && useTemplates.getState().fromCache)
    useTemplates.setState({ templates: cached });
  try {
    const { templates } = await api.listTemplates();
    if (gen !== writeGen) return; // a save/delete landed meanwhile: its list is newer
    store(templates, false);
  } catch {
    // Offline / server down: keep showing the cached list.
  }
}

/** Vietnamese message for a failed template write. */
export function templateError(err: unknown): string {
  if (isNetworkError(err)) return 'Cần có mạng để lưu/xóa mẫu — thử lại khi online.';
  if (err instanceof ApiError && err.status === 409) return 'Đã đủ 50 mẫu — xóa bớt mẫu cũ trước.';
  if (err instanceof ApiError && err.status === 400) return 'Mẫu không hợp lệ (tối đa 200 món).';
  return 'Không lưu được mẫu, thử lại sau.';
}

export async function saveTemplate(tpl: ChecklistTemplate): Promise<void> {
  await api.putTemplate(tpl);
  writeGen++;
  const rest = useTemplates.getState().templates.filter((t) => t.id !== tpl.id);
  store([tpl, ...rest], false);
}

export async function removeTemplate(id: string): Promise<void> {
  await api.deleteTemplate(id);
  writeGen++;
  store(
    useTemplates.getState().templates.filter((t) => t.id !== id),
    false,
  );
}
