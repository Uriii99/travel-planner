import {
  EXPENSE_CATEGORY_LABEL,
  knownCategory,
  PAYMENT_METHOD_LABEL,
  paymentMethodLabel,
} from '../features/expenses/categories';
import type { ExpenseCategory, PaymentMethod, Trip } from '../types/trip';
import { todayInVietnam } from './dates';
import { EXPENSE_GROUP_LABEL, expenseGroup, groupTotals } from './expenseGroups';
import { budgetStats, byCategory, byPaymentMethod, totalSpent } from './expenseStats';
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
  // The three groups (mockup expense-groups §5), once there is anything to split.
  if (trip.expenses.length) {
    const g = groupTotals(trip.expenses, trip);
    lines.push(
      `Cố định ${formatVndShort(g.fixed)} · Phát sinh ${formatVndShort(g.variable)} · Ngoài kế hoạch ${formatVndShort(g.outside)}`,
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

/** "2026-01-16" → "16/01/2026". */
const fullDate = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Expenses as CSV, UTF-8 BOM so Excel shows Vietnamese correctly, CRLF line ends. After the
 * list, one blank row, then a "TỔNG KẾT" block (mockup expense-groups §5): label in column
 * A, amount in column D like the list's. Totals are computed here — no formulas (they are
 * neutralised against injection, and depend on Excel's locale). `today` dates the export:
 * "Phát sinh mỗi ngày" changes as the trip goes on.
 */
export function expensesCsv(trip: Trip, today: string = todayInVietnam()): string {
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
    'Nhóm',
  ];
  const rows = [...trip.expenses]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((e) =>
      [
        e.date,
        EXPENSE_CATEGORY_LABEL[knownCategory(e.category)],
        paymentMethodLabel(e.paymentMethod),
        e.amount,
        e.note ?? '',
        (e.activityId && actTitle.get(e.activityId)) || '',
        // One row per payment; a spread entry says over how many days (empty = one).
        e.spreadDays ?? '',
        EXPENSE_GROUP_LABEL[expenseGroup(e, trip)],
      ]
        .map(csvCell)
        .join(','),
    );
  const s = budgetStats(trip.expenses, trip.budget, trip.startDate, trip.endDate, today);
  const g = s.groups;
  const sum: [string, number][] = [['Tổng đã chi', s.total]];
  if (s.remaining !== null) sum.push(['Ngân sách', trip.budget!], ['Còn lại', s.remaining]);
  sum.push(['Cố định', g.fixed], ['Phát sinh trong chuyến', g.variable]);
  if (s.avgPerDay !== null)
    sum.push([
      `Phát sinh mỗi ngày (${s.phase === 'after' ? `÷ ${s.tripDays} ngày` : `${s.daysDone} ngày đã qua`})`,
      s.avgPerDay,
    ]);
  sum.push(
    ['Ngoài kế hoạch (trước / sau ngày đi)', g.outside],
    ['  · Trước chuyến', g.outsideBefore],
    ['  · Sau chuyến', g.outsideAfter],
  );
  const cats = byCategory(trip.expenses);
  for (const c of CATEGORIES)
    if (cats[c]) sum.push([`Theo danh mục: ${EXPENSE_CATEGORY_LABEL[c]}`, cats[c]!]);
  const pay = byPaymentMethod(trip.expenses);
  for (const m of METHODS)
    if (pay[m] > 0) sum.push([`Theo thanh toán: ${PAYMENT_METHOD_LABEL[m]}`, pay[m]]);
  const summary = [
    '',
    csvCell(`TỔNG KẾT (xuất ${fullDate(today)})`),
    ...sum.map(([label, amount]) => [label, '', '', amount].map(csvCell).join(',')),
  ];
  return '﻿' + [header.map(csvCell).join(','), ...rows, ...summary].join('\r\n');
}
