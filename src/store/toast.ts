import { create } from 'zustand';

export type Toast = {
  id: number;
  message: string;
  undo?: () => void;
  /** A second, non-destructive action next to "Hoàn tác" — e.g. "Xem" jumping to where a
   *  quick-added item landed (speed-dial flow B: confirm in place, navigate by choice). */
  action?: ToastAction;
};

/** `keep`: the action only touches the store (e.g. "Ghi chi …"), so it stays useful after
 *  the trip page that showed it unmounts; page-bound ones ("Xem") are dropped then. */
export type ToastAction = { label: string; onClick: () => void; keep?: boolean };

type ToastState = {
  toast: Toast | null;
  /** A screen with its own docked bar at the bottom (Hành lý's add bar) asks the toast to
   *  sit above it on desktop instead of on top of it (B8). */
  raised: boolean;
  /** The "Có bản mới" bar is on screen: a toast at the bottom edge lifts above it (#102). */
  updateBar: boolean;
};

/** One toast at a time: a newer message replaces the older one (no stacking on a phone). */
export const useToast = create<ToastState>()(() => ({
  toast: null,
  raised: false,
  updateBar: false,
}));

/** While mounted (call from an effect), toasts sit above the screen's docked bottom bar. */
export function raiseToasts(): () => void {
  useToast.setState({ raised: true });
  return () => useToast.setState({ raised: false });
}

let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
export const TOAST_MS = 5000;

/**
 * Show a short confirmation, optionally with "Hoàn tác" (spec §1.2 rule 5: undo beats
 * asking first). Auto-hides after 5 s.
 */
export function showToast(message: string, undo?: () => void, action?: ToastAction): void {
  const toast = { id: ++seq, message, undo, action };
  useToast.setState({ toast });
  clearTimeout(timer);
  timer = setTimeout(() => dismissToast(toast.id), TOAST_MS);
}

export function dismissToast(id?: number): void {
  const cur = useToast.getState().toast;
  if (cur && (id === undefined || cur.id === id)) useToast.setState({ toast: null });
}
