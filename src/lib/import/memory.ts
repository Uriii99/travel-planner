import type { ColumnField, ColumnMapping } from './types';

/**
 * Remembered column mappings, keyed by the folded header row ("ngay|gio|hoat dong").
 * Only the columns the USER changed are stored (as overrides on top of the automatic
 * guess), so a column the guesser learns later — "Vị trí", "Hoạt động 2", "Đã thanh
 * toán" — is never pinned to "Bỏ qua" by an old memory. Only header names + field names
 * are stored (no trip data); a small cap keeps it bounded. localStorage is per-origin and
 * not per-user, which is fine for this non-personal setting.
 */
const KEY = 'travel-planner:import-mappings:v2';
/** v1 stored whole mappings, including guesses that were wrong at the time. */
const OLD_KEY = 'travel-planner:import-mappings';
const MAX = 20;

type Entry = { sig: string; width: number; overrides: [number, ColumnField][] };

function load(): Entry[] {
  try {
    localStorage.removeItem(OLD_KEY);
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Entry[]) : [];
  } catch {
    return [];
  }
}

/** The automatic guess with the user's earlier corrections for this header applied. */
export function recallMapping(sig: string, guessed: ColumnMapping): ColumnMapping {
  const hit = load().find((e) => e.sig === sig);
  if (!hit || hit.width !== guessed.length || !Array.isArray(hit.overrides)) return guessed;
  const out = [...guessed];
  for (const [i, f] of hit.overrides) {
    if (Number.isInteger(i) && i >= 0 && i < out.length && typeof f === 'string') out[i] = f;
  }
  return out;
}

/** Store only where `mapping` differs from what was guessed; nothing changed → forget. */
export function rememberMapping(sig: string, mapping: ColumnMapping, guessed: ColumnMapping): void {
  try {
    const rest = load().filter((e) => e.sig !== sig);
    const overrides = mapping.flatMap((f, i): [number, ColumnField][] =>
      f !== guessed[i] ? [[i, f]] : [],
    );
    const next = overrides.length ? [{ sig, width: mapping.length, overrides }, ...rest] : rest;
    localStorage.setItem(KEY, JSON.stringify(next.slice(0, MAX)));
  } catch {
    // private mode / quota: remembering is a convenience
  }
}
