import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { normName, useDuplicateConfirm } from '../../components/useDuplicateConfirm';
import { btnPrimary, btnSecondary, INPUT_CLS } from '../../components/ui';
import { roomFor } from '../../store/tripOps';
import { LIMITS } from '../../types/tripSchema';
import type { Trip } from '../../types/trip';

/**
 * Tiny add dialog for one checklist item — the checklist's own add flow is the docked bar
 * inside its tab, which the speed dial cannot reach from other tabs (owner decision: forms
 * open IN PLACE, the tab never jumps first). Same two fields as the bar: item text +
 * optional group, with the existing group names as a datalist so reusing one is typing
 * two letters instead of the whole name.
 */
export function ChecklistItemDialog({
  trip,
  onSave,
  onClose,
}: {
  trip: Trip;
  onSave: (text: string, group?: string, note?: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const [note, setNote] = useState('');
  const groupNames = [
    ...new Set(trip.checklist.map((i) => i.group?.trim()).filter(Boolean)),
  ] as string[];
  // Same cap the docked bar enforces — the op itself is a no-op when full, so say so here.
  const full = roomFor.checklist(trip) === 0;
  const canSave = text.trim().length > 0 && !full;

  const { guard, dialog: dupDialog } = useDuplicateConfirm();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const name = text.trim();
    guard(
      // group + text is the identity (same as the docked bar / template merging).
      // Group compared trimmed + case-sensitive, like the list groups (review UI-6 round 8).
      trip.checklist.some(
        (i) => normName(i.text) === normName(name) && (i.group ?? '').trim() === group.trim(),
      ),
      name,
      () => {
        onSave(name, group.trim() || undefined, note.trim() || undefined);
        onClose();
      },
      () => {
        setText('');
        // Back to the field once the confirm has gone (its close would hand focus to the
        // now-disabled submit button, i.e. nowhere — review UI-6 round 6).
        setTimeout(() => document.getElementById('cld-text')?.focus(), 0);
      },
    );
  };

  return (
    <>
      <Dialog open onClose={onClose} title="Thêm món đồ">
        <form onSubmit={submit} className="space-y-3">
          {full && (
            <p role="alert" className="text-xs font-medium text-amber-700">
              Đã đủ {LIMITS.checklist} món — xóa bớt món cũ để thêm mới.
            </p>
          )}
          <div>
            <label htmlFor="cld-text" className="mb-1 block text-sm font-medium text-slate-700">
              Món cần mang
            </label>
            <input
              id="cld-text"
              className={INPUT_CLS}
              placeholder="Ví dụ: Áo khoác lạnh"
              value={text}
              maxLength={500}
              autoFocus
              // Dialog focuses [data-autofocus] after showModal — React's autoFocus runs
              // too early, so without it the X got focus and no keyboard came up (review
              // UI-6 round 6; same as BookingForm / ActivityDialog).
              data-autofocus
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="cld-group" className="mb-1 block text-sm font-medium text-slate-700">
              Nhóm <span className="font-normal text-slate-400">(không bắt buộc)</span>
            </label>
            <input
              id="cld-group"
              className={INPUT_CLS}
              placeholder="Ví dụ: Quần áo"
              value={group}
              list="cld-groups"
              maxLength={100}
              onChange={(e) => setGroup(e.target.value)}
            />
            <datalist id="cld-groups">
              {groupNames.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="cld-note" className="mb-1 block text-sm font-medium text-slate-700">
              Ghi chú <span className="font-normal text-slate-400">(không bắt buộc)</span>
            </label>
            <input
              id="cld-note"
              className={INPUT_CLS}
              placeholder="Ví dụ: loại gấp gọn, mua size 50+ cho bé"
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className={btnSecondary}>
              Hủy
            </button>
            <button type="submit" disabled={!canSave} className={`${btnPrimary} flex-1`}>
              Thêm món
            </button>
          </div>
        </form>
      </Dialog>
      {dupDialog}
    </>
  );
}
