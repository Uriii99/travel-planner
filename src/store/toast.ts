import { create } from 'zustand';

export type Toast = { id: number; message: string; undo?: () => void };

type ToastState = { toast: Toast | null };

/** One toast at a time: a newer message replaces the older one (no stacking on a phone). */
export const useToast = create<ToastState>()(() => ({ toast: null }));

let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
export const TOAST_MS = 5000;

/**
 * Show a short confirmation, optionally with "Hoàn tác" (spec §1.2 rule 5: undo beats
 * asking first). Auto-hides after 5 s.
 */
export function showToast(message: string, undo?: () => void): void {
  const toast = { id: ++seq, message, undo };
  useToast.setState({ toast });
  clearTimeout(timer);
  timer = setTimeout(() => dismissToast(toast.id), TOAST_MS);
}

export function dismissToast(id?: number): void {
  const cur = useToast.getState().toast;
  if (cur && (id === undefined || cur.id === id)) useToast.setState({ toast: null });
}
