import { Bed, Camera, Car, ShoppingBag, Tag, Utensils, type LucideIcon } from 'lucide-react';
import type { ActivityCategory, ActivityStatus } from '../../types/trip';

/** Colours from the approved mockup. Full class strings so Tailwind can see them. */
export const CATEGORIES: Record<
  ActivityCategory,
  { label: string; icon: LucideIcon; chip: string }
> = {
  sight: { label: 'Tham quan', icon: Camera, chip: 'bg-[#0ea5e9]/10 text-[#0ea5e9]' },
  food: { label: 'Ăn uống', icon: Utensils, chip: 'bg-[#f97316]/10 text-[#f97316]' },
  move: { label: 'Di chuyển', icon: Car, chip: 'bg-[#8b5cf6]/10 text-[#8b5cf6]' },
  stay: { label: 'Lưu trú', icon: Bed, chip: 'bg-[#10b981]/10 text-[#10b981]' },
  shopping: { label: 'Mua sắm', icon: ShoppingBag, chip: 'bg-[#ec4899]/10 text-[#ec4899]' },
  other: { label: 'Khác', icon: Tag, chip: 'bg-[#64748b]/10 text-[#64748b]' },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as ActivityCategory[];

export const STATUS_BG: Record<ActivityStatus, string> = {
  planned: 'bg-brand-600',
  done: 'bg-sage-600', // = .mk-done on the map ("Mực & giấy": sage = done)
  skipped: 'bg-[#94a3b8]',
};

export const STATUS_LABEL: Record<ActivityStatus, string> = {
  planned: 'Chưa đi',
  done: 'Đã đi',
  skipped: 'Bỏ qua',
};
