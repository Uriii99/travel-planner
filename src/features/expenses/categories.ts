import {
  BedDouble,
  Bus,
  Ellipsis,
  ShoppingBag,
  Ticket,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type { ExpenseCategory, PaymentMethod } from '../../types/trip';

/** Icon per expense category — the quick form's category row is icon + label (UI-3). */
export const EXPENSE_CATEGORY_ICON: Record<ExpenseCategory, LucideIcon> = {
  food: UtensilsCrossed,
  transport: Bus,
  stay: BedDouble,
  ticket: Ticket,
  shopping: ShoppingBag,
  other: Ellipsis,
};

/** Single source for expense category/payment labels — previously declared twice
 * (ExpenseForm + ExpensesView) and guaranteed to drift (review phase-3, misc). */
export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  food: 'Ăn uống',
  transport: 'Di chuyển',
  stay: 'Lưu trú',
  ticket: 'Vé tham quan',
  shopping: 'Mua sắm',
  other: 'Khác',
};

export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  transfer: 'Chuyển khoản',
  card: 'Thẻ',
};

export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

export const CATEGORY_CHIP: Record<ExpenseCategory, string> = {
  food: 'bg-orange-100 text-orange-700',
  transport: 'bg-sky-100 text-sky-700',
  stay: 'bg-violet-100 text-violet-700',
  ticket: 'bg-emerald-100 text-emerald-700',
  shopping: 'bg-pink-100 text-pink-700',
  other: 'bg-slate-100 text-slate-600',
};
