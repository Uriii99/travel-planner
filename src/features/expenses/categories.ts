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

export { knownCategory } from '../../lib/expenseCategory';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  transfer: 'Chuyển khoản',
  card: 'Thẻ',
};

export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

/** A payment method from a newer build is labelled "Khác" instead of a blank (#74). */
export const paymentMethodLabel = (m: string): string =>
  (PAYMENT_METHODS as string[]).includes(m) ? PAYMENT_METHOD_LABEL[m as PaymentMethod] : 'Khác';

export const CATEGORY_CHIP: Record<ExpenseCategory, string> = {
  food: 'bg-cat-food/15 text-cat-food',
  transport: 'bg-cat-transport/15 text-cat-transport',
  stay: 'bg-cat-stay/15 text-cat-stay',
  ticket: 'bg-cat-ticket/15 text-cat-ticket',
  shopping: 'bg-cat-shopping/15 text-cat-shopping',
  other: 'bg-slate-100 text-slate-600',
};

/** Bright fill per category for bar segments (mockup-aqua budget bar). */
export const CATEGORY_FILL: Record<ExpenseCategory, string> = {
  food: 'bg-cat-food-fill',
  transport: 'bg-cat-transport-fill',
  stay: 'bg-cat-stay-fill',
  ticket: 'bg-cat-ticket-fill',
  shopping: 'bg-cat-shopping-fill',
  other: 'bg-cat-other-fill',
};
