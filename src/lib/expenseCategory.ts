import type { ExpenseCategory } from '../types/trip';

/** Every expense category this build can draw. */
export const EXPENSE_CATEGORY_KEYS: ExpenseCategory[] = [
  'food',
  'transport',
  'stay',
  'ticket',
  'shopping',
  'other',
];

/** A category this build does not know (a newer build's) draws as "other", never a crash (#74). */
export const knownCategory = (c: string): ExpenseCategory =>
  (EXPENSE_CATEGORY_KEYS as string[]).includes(c) ? (c as ExpenseCategory) : 'other';
