import type { ReactNode } from 'react';
import { Dialog } from '../../components/Dialog';
import { btnGhost, btnPrimary, btnSecondary } from '../../components/ui';
import { formatDayMonth } from '../../lib/dates';
import { formatVnd } from '../../lib/money';
import { plannedCategory, type DuplicateHit } from '../../lib/expenseDuplicate';
import type { ExpenseCategory, Trip } from '../../types/trip';
import { EXPENSE_CATEGORY_LABEL } from './categories';

/**
 * Issue #108 "Khoản ghi trùng?": one shape for every likely twin (mockup
 * issue-108-notice) — what it matches, the matched entry as a card, "Bạn muốn tiếp tục
 * ghi?". The safe button has focus, so a second Enter never logs the money twice. Brand
 * colours, not red: adding is not destructive. With `onLink` (a booking's "Ghi chi" next
 * to a hand-logged twin) the safe choice is to link that entry instead.
 */
export function DuplicateExpenseDialog({
  lead,
  amount,
  date,
  category,
  source,
  planned,
  note,
  onContinue,
  onLink,
  onClose,
}: {
  lead: ReactNode;
  amount: number;
  date: string;
  category: ExpenseCategory;
  /** The chip under the card: where the matched entry came from. */
  source: string;
  /** The match is an itinerary's planned cost, not an expense (dashed chip). */
  planned?: boolean;
  note?: string;
  onContinue: () => void;
  onLink?: () => void;
  onClose: () => void;
}) {
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Dialog open onClose={onClose} title="Khoản ghi trùng?" size="sm:max-w-sm">
      <div className="space-y-3 text-sm text-slate-600">
        <p>{lead}</p>
        <div className="rounded-btn border border-slate-200 px-3 py-2">
          <p>
            <b className="text-base text-slate-800 tabular-nums">{formatVnd(amount)}</b> ·{' '}
            {formatDayMonth(date)} · {EXPENSE_CATEGORY_LABEL[category] ?? category}
          </p>
          <span
            className={`mt-1 inline-block rounded-chip px-2.5 py-0.5 text-xs ${
              planned
                ? 'border border-dashed border-brand-500 bg-brand-50 text-brand-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {source}
          </span>
        </div>
        <p className="font-semibold text-slate-800">Bạn muốn tiếp tục ghi?</p>
        {note && <p className="text-xs text-slate-500">{note}</p>}
      </div>
      {onLink ? (
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            data-autofocus
            autoFocus
            onClick={run(onLink)}
            className={btnPrimary}
          >
            Không – gắn khoản đó vào đặt chỗ
          </button>
          <button type="button" onClick={run(onContinue)} className={btnSecondary}>
            Tiếp tục ghi khoản mới
          </button>
          <button type="button" onClick={onClose} className={btnGhost}>
            Hủy
          </button>
        </div>
      ) : (
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" data-autofocus autoFocus onClick={onClose} className={btnSecondary}>
            Không ghi
          </button>
          <button type="button" onClick={run(onContinue)} className={btnPrimary}>
            Tiếp tục ghi
          </button>
        </div>
      )}
    </Dialog>
  );
}

/** The expense form's "Khoản ghi trùng?" for a hit of findLikelyDuplicate (issue #108). */
export function ExpenseTwinDialog({
  trip,
  hit,
  onContinue,
  onClose,
}: {
  trip: Trip;
  hit: DuplicateHit;
  onContinue: () => void;
  onClose: () => void;
}) {
  if (hit.kind === 'planned')
    return (
      <DuplicateExpenseDialog
        lead="Khoản bạn đang ghi trùng số tiền, ngày và nhóm với chi phí dự kiến trong lịch trình:"
        amount={hit.activity.plannedCost ?? 0}
        date={hit.date}
        category={plannedCategory(hit.activity)}
        source={`Dự kiến: ${hit.activity.title}`}
        planned
        note="Dự kiến không tính vào tổng chi – nếu đây là tiền đã trả thật thì cứ ghi."
        onContinue={onContinue}
        onClose={onClose}
      />
    );
  const e = hit.expense;
  const title =
    hit.rule === 'activity' && e.activityId
      ? trip.days.flatMap((d) => d.activities).find((a) => a.id === e.activityId)?.title
      : undefined;
  const lead =
    hit.rule === 'activity' ? (
      <>
        Hoạt động <b className="text-slate-800">{title ?? 'này'}</b> đã có khoản chi:
      </>
    ) : hit.rule === 'booking' ? (
      'Khoản bạn đang ghi trùng số tiền và nhóm với khoản đã ghi từ đặt chỗ:'
    ) : (
      'Khoản bạn đang ghi trùng số tiền, ngày và nhóm với:'
    );
  return (
    <DuplicateExpenseDialog
      lead={lead}
      amount={e.amount}
      date={e.date}
      category={e.category}
      // The lead already names the activity; the chip says how the entry got there — an
      // import stays "Nhập từ file" (review PR #115).
      source={hit.rule === 'activity' && e.source !== 'import' ? 'Ghi từ lịch trình' : hit.source}
      note={hit.rule === 'activity' ? 'Ví dụ trả cọc rồi trả nốt thì cứ ghi tiếp.' : undefined}
      onContinue={onContinue}
      onClose={onClose}
    />
  );
}
