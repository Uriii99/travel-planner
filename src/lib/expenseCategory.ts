import type { ExpenseCategory, PaymentMethod } from '../types/trip';

/** Every expense category this build can draw. */
export const EXPENSE_CATEGORY_KEYS: ExpenseCategory[] = [
  'food',
  'transport',
  'stay',
  'ticket',
  'shopping',
  'other',
];

/** Every payment method this build can draw. */
export const PAYMENT_METHOD_KEYS: PaymentMethod[] = ['cash', 'transfer', 'card'];

/** A payment method this build does not know (a newer build's), or undefined: it is not summed. */
export const knownPaymentMethod = (m: string): PaymentMethod | undefined =>
  (PAYMENT_METHOD_KEYS as string[]).includes(m) ? (m as PaymentMethod) : undefined;

/** A category this build does not know (a newer build's) draws as "other", never a crash (#74). */
export const knownCategory = (c: string): ExpenseCategory =>
  (EXPENSE_CATEGORY_KEYS as string[]).includes(c) ? (c as ExpenseCategory) : 'other';
