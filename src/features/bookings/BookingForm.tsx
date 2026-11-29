import { useState } from 'react';
import { Dialog, btnPrimary, inputCls, labelCls } from '../../components/Dialog';
import type { Booking, BookingType } from '../../types/trip';

const TYPES: { key: BookingType; label: string }[] = [
  { key: 'flight', label: 'Máy bay' },
  { key: 'train', label: 'Tàu' },
  { key: 'bus', label: 'Xe khách' },
  { key: 'hotel', label: 'Khách sạn' },
  { key: 'other', label: 'Khác' },
];

/**
 * Booking create/edit dialog. Times are entered as datetime-local Vietnam wall-clock —
 * the same convention used everywhere else in the trip (no offset stored).
 */
export function BookingForm({
  initial,
  onSave,
  onClose,
}: {
  initial?: Booking;
  onSave: (input: Omit<Booking, 'id'>) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState<BookingType>(initial?.type ?? 'flight');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [start, setStart] = useState(initial?.start ?? '');
  const [end, setEnd] = useState(initial?.end ?? '');
  const [code, setCode] = useState(initial?.code ?? '');
  const [cost, setCost] = useState(initial?.cost ? String(initial.cost) : '');
  const [note, setNote] = useState(initial?.note ?? '');

  const canSave = title.trim().length > 0 && start.length >= 10;
  const costNum = cost.trim() ? Math.round(Number(cost.trim().replace(/[.,\s]/g, ''))) : undefined;
  const costOk =
    costNum === undefined || (Number.isSafeInteger(costNum) && costNum >= 0 && costNum <= 1e12);

  const save = () => {
    if (!canSave || !costOk) return;
    onSave({
      type,
      title: title.trim(),
      start,
      end: end || undefined,
      code: code.trim() || undefined,
      cost: costNum,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={initial ? 'Sửa đặt chỗ' : 'Thêm đặt chỗ'}>
      <div className="space-y-3 px-5 pb-5 pt-1">
        <div className="grid grid-cols-5 gap-1.5">
          {TYPES.map((t) => (
            <button
              key={t.key}
              onClick={() => setType(t.key)}
              aria-pressed={type === t.key}
              className={`min-h-10 rounded-xl border text-xs font-medium ${
                type === t.key
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div>
          <label className={labelCls} htmlFor="bk-title">
            Tên <span className="font-normal text-slate-400">(vd VN245 HN–Đà Nẵng)</span>
          </label>
          <input
            id="bk-title"
            autoFocus
            className={inputCls}
            value={title}
            maxLength={500}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <label className={labelCls} htmlFor="bk-start">
              Bắt đầu
            </label>
            <input
              id="bk-start"
              type="datetime-local"
              className={inputCls}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div className="flex-1">
            <label className={labelCls} htmlFor="bk-end">
              Kết thúc <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="bk-end"
              type="datetime-local"
              className={inputCls}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <label className={labelCls} htmlFor="bk-code">
              Mã đặt chỗ <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="bk-code"
              className={inputCls}
              value={code}
              maxLength={100}
              placeholder="vd 7KLM2P"
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className="flex-1">
            <label className={labelCls} htmlFor="bk-cost">
              Giá <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="bk-cost"
              inputMode="numeric"
              className={`${inputCls} ${costOk ? '' : 'border-red-400'}`}
              value={cost}
              placeholder="vd 1500000"
              onChange={(e) => setCost(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className={labelCls} htmlFor="bk-note">
            Ghi chú <span className="font-normal text-slate-400">(tuỳ chọn)</span>
          </label>
          <input
            id="bk-note"
            className={inputCls}
            value={note}
            maxLength={5000}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <button
          className={`${btnPrimary} min-h-12 w-full`}
          disabled={!canSave || !costOk}
          onClick={save}
        >
          {initial ? 'Lưu thay đổi' : 'Thêm'}
        </button>
      </div>
    </Dialog>
  );
}
