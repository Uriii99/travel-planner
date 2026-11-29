import type { ColumnMapping } from './types';

/**
 * Remembered column mappings, keyed by the folded header row ("ngay|gio|hoat dong"), so a
 * sheet exported the same way twice maps itself. Only header names + field names are
 * stored (no trip data); a small cap keeps it bounded. localStorage is per-origin and
 * not per-user, which is fine for this non-personal setting.
 */
const KEY = 'travel-planner:import-mappings';
const MAX = 20;

type Store = { sig: string; mapping: ColumnMapping }[];

function load(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Store) : [];
  } catch {
    return [];
  }
}

export function recallMapping(sig: string, width: number): ColumnMapping | undefined {
  const hit = load().find((e) => e.sig === sig);
  return hit && hit.mapping.length === width ? hit.mapping : undefined;
}

export function rememberMapping(sig: string, mapping: ColumnMapping): void {
  try {
    const rest = load().filter((e) => e.sig !== sig);
    localStorage.setItem(KEY, JSON.stringify([{ sig, mapping }, ...rest].slice(0, MAX)));
  } catch {
    // private mode / quota: remembering is a convenience
  }
}
