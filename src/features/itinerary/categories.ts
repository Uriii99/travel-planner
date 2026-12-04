import { Bed, Camera, Car, ShoppingBag, Tag, Utensils, type LucideIcon } from 'lucide-react';
import type { ActivityCategory, ActivityStatus } from '../../types/trip';

/** Category chips: the mockup hues kept, as Tailwind -50 background / -700 text pairs so
 *  every chip reads ≥ 4.5:1 (the old 10% tint + 500 text was ~2.6:1 — GĐ 8 UI-1, F1).
 *  Full class strings so Tailwind can see them. */
export const CATEGORIES: Record<
  ActivityCategory,
  { label: string; icon: LucideIcon; chip: string }
> = {
  sight: { label: 'Tham quan', icon: Camera, chip: 'bg-sky-50 text-sky-700' },
  food: { label: 'Ăn uống', icon: Utensils, chip: 'bg-orange-50 text-orange-700' },
  move: { label: 'Di chuyển', icon: Car, chip: 'bg-violet-50 text-violet-700' },
  stay: { label: 'Lưu trú', icon: Bed, chip: 'bg-emerald-50 text-emerald-700' },
  shopping: { label: 'Mua sắm', icon: ShoppingBag, chip: 'bg-pink-50 text-pink-700' },
  other: { label: 'Khác', icon: Tag, chip: 'bg-slate-100 text-slate-600' },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as ActivityCategory[];

export const STATUS_BG: Record<ActivityStatus, string> = {
  planned: 'bg-brand-600',
  done: 'bg-sage-600', // = .mk-done on the map (palm green = done)
  skipped: 'bg-[#94a3b8]',
};

export const STATUS_LABEL: Record<ActivityStatus, string> = {
  planned: 'Chưa đi',
  done: 'Đã đi',
  skipped: 'Bỏ qua',
};
