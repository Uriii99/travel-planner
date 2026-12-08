import { EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from '../features/expenses/categories';
import type { ExpenseCategory, PaymentMethod, Trip } from '../types/trip';
import { byCategory, byPaymentMethod, totalSpent } from './expenseStats';
import { formatVnd, formatVndShort } from './money';

const CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[];
const METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

/** Compact plain-text summary for pasting into Zalo/Messenger. */
export function summaryText(trip: Trip): string {
  const total = totalSpent(trip.expenses);
  const lines = [`${trip.name} — tổng chi ${formatVnd(total)}`];
  if (trip.budget) {
    const pct = Math.round((total / trip.budget) * 100);
    const diff = trip.budget - total;
    lines.push(
      `Ngân sách ${formatVnd(trip.budget)} — đã dùng ${pct}%, ${
        diff >= 0 ? `còn ${formatVnd(diff)}` : `vượt ${formatVnd(-diff)}`
      }`,
    );
  }
  const cats = byCategory(trip.expenses);
  const catStr = CATEGORIES.filter((c) => cats[c])
    .map((c) => `${EXPENSE_CATEGORY_LABEL[c]} ${formatVndShort(cats[c]!)}`)
    .join(', ');
  if (catStr) lines.push(catStr);
  const pay = byPaymentMethod(trip.expenses);
  const payStr = METHODS.filter((m) => pay[m] > 0)
    .map((m) => `${PAYMENT_METHOD_LABEL[m]} ${formatVndShort(pay[m])}`)
    .join(', ');
  if (payStr) lines.push(payStr);
  return lines.join('\n');
}

/**
 * One CSV cell: always quoted, quotes doubled, and a leading = + - @ (or tab/CR) is
 * neutralised with an apostrophe — otherwise a note like "=HYPERLINK(...)" becomes a
 * live formula when the file is opened in Excel (CSV/formula injection).
 */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Expenses as CSV, UTF-8 BOM so Excel shows Vietnamese correctly, CRLF line ends. */
export function expensesCsv(trip: Trip): string {
  const actTitle = new Map(trip.days.flatMap((d) => d.activities.map((a) => [a.id, a.title])));
  const header = [
    'Ngày',
    'Danh mục',
    'Thanh toán',
    'Số tiền (VND)',
    'Ghi chú',
    'Hoạt động',
    // Nights for a stay, days otherwise — neutral header (review PR #64).
    'Chia (ngày/đêm)',
  ];
  const rows = [...trip.expenses]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((e) =>
      [
        e.date,
        EXPENSE_CATEGORY_LABEL[e.category],
        PAYMENT_METHOD_LABEL[e.paymentMethod],
        e.amount,
        e.note ?? '',
        (e.activityId && actTitle.get(e.activityId)) || '',
        // One row per payment; a spread entry says over how many days (empty = one).
        e.spreadDays ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  return '﻿' + [header.map(csvCell).join(','), ...rows].join('\r\n');
}
