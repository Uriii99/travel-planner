import { Check, ClipboardPaste, FileUp, LoaderCircle, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Dialog, btnPrimary, btnSecondary, inputCls, labelCls } from '../../components/Dialog';
import { addDays, formatDateRange, todayInVietnam } from '../../lib/dates';
import {
  annotateForTarget,
  applyImport,
  inferRange,
  isPlaceable,
  type ImportTarget,
} from '../../lib/import/apply';
import { parseInWorker } from '../../lib/import/client';
import { headerSignature } from '../../lib/import/columns';
import { recallMapping, rememberMapping } from '../../lib/import/memory';
import { buildRows, planTable, type TablePlan } from '../../lib/import/pipeline';
import {
  ACCEPTED_EXTENSIONS,
  extensionOf,
  IMAGE_EXTENSIONS,
} from '../../lib/import/sources/formats';
import {
  IMPORT_LIMITS,
  type ColumnField,
  type ImportRow,
  type SourceResult,
} from '../../lib/import/types';
import { navigate, tripPath } from '../../lib/router';
import { importTripJson } from '../../lib/tripBackup';
import { MAX_NAME_LENGTH } from '../../lib/tripValidation';
import { useTrips } from '../../store/trips';
import type { Trip } from '../../types/trip';
import { PreviewTable } from './PreviewTable';

type TableSource = Extract<SourceResult, { kind: 'table' }>;
type Step =
  | { name: 'source' }
  | { name: 'reading' }
  | { name: 'map'; source: TableSource; sheet: number; plan: TablePlan }
  | { name: 'preview' }
  | { name: 'done'; tripId: string; added: number; skipped: number; undo?: Trip };

const FIELD_LABEL: Record<ColumnField, string> = {
  date: 'Ngày',
  time: 'Giờ (từ–đến)',
  start: 'Giờ bắt đầu',
  end: 'Giờ kết thúc',
  title: 'Hoạt động',
  place: 'Địa điểm',
  note: 'Ghi chú',
  cost: 'Chi phí',
  category: 'Loại',
  ignore: '— Bỏ qua —',
};
const FIELDS = Object.keys(FIELD_LABEL) as ColumnField[];
const colName = (i: number) =>
  String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');

/**
 * "Nhập lịch trình" (GĐ5): source → column mapping (tables) → editable preview → write.
 * Reading happens in a Web Worker on this device; the result is one ordinary trip edit
 * (insertTrip / updateTrip → IndexedDB of this user → sync queue). Mounted only while
 * open and lazy-loaded, so none of this is in the app shell.
 */
export default function ImportDialog({ trip, onClose }: { trip?: Trip; onClose: () => void }) {
  const { insertTrip, updateTrip } = useTrips();
  const year = Number((trip?.startDate ?? todayInVietnam()).slice(0, 4));
  const [step, setStep] = useState<Step>({ name: 'source' });
  const [error, setError] = useState<string | null>(null);
  const [pasted, setPasted] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [label, setLabel] = useState('Lịch trình nhập');
  const cancelRef = useRef<() => void>(() => {});

  // Target: merge into this trip (default when opened from a trip) or a new trip.
  const [mode, setMode] = useState<'existing' | 'new'>(trip ? 'existing' : 'new');
  const [extend, setExtend] = useState(false);
  const [newName, setNewName] = useState('');
  const [newStart, setNewStart] = useState('');

  const defaultStart = useMemo(
    () => inferRange(rows, addDays(todayInVietnam(), 7)).startDate,
    [rows],
  );
  const target: ImportTarget =
    mode === 'existing' && trip
      ? { kind: 'existing', trip, extend }
      : {
          kind: 'new',
          name: (newName || label).trim().slice(0, MAX_NAME_LENGTH),
          startDate: newStart || defaultStart,
        };
  // Cheap (≤ 2000 rows): recomputed every render so it always matches the current target.
  const annotated = annotateForTarget(rows, target);
  const placeable = annotated.filter(isPlaceable).length;
  const startForPreview = target.kind === 'existing' ? target.trip.startDate : target.startDate;

  const run = async (job: Parameters<typeof parseInWorker>[0], name: string) => {
    setError(null);
    setStep({ name: 'reading' });
    const task = parseInWorker(job);
    cancelRef.current = task.cancel;
    const out = await task.promise;
    if (!out.ok) {
      setError(out.error);
      setStep({ name: 'source' });
      return;
    }
    setLabel(name);
    const src = out.result;
    if (src.kind === 'tripJson') {
      const restored = importTripJson(src.text);
      if (!restored.ok) {
        setError(restored.error);
        setStep({ name: 'source' });
        return;
      }
      insertTrip(restored.trip);
      setStep({ name: 'done', tripId: restored.trip.id, added: -1, skipped: 0 });
      return;
    }
    if (src.kind === 'lines') {
      showPreview(buildRows(src, { year }));
      return;
    }
    openMap(src, 0);
  };

  const openMap = (source: TableSource, sheet: number) => {
    const plan = planTable(source.sheets[sheet]!.rows, year);
    if (plan.hasHeader) {
      const remembered = recallMapping(headerSignature(plan.rows[0]!), plan.mapping.length);
      if (remembered) plan.mapping = remembered;
    }
    setStep({ name: 'map', source, sheet, plan });
  };

  const showPreview = (built: ImportRow[]) => {
    if (built.length === 0) {
      setError('Không tìm thấy hoạt động nào trong nội dung này.');
      setStep({ name: 'source' });
      return;
    }
    setRows(built);
    setStep({ name: 'preview' });
  };

  const onFile = async (file: File) => {
    const ext = extensionOf(file.name);
    const limit = IMAGE_EXTENSIONS.includes(ext)
      ? IMPORT_LIMITS.imageBytes
      : IMPORT_LIMITS.fileBytes;
    if (file.size > limit) {
      setError(`File quá lớn (tối đa ${Math.round(limit / 1024 / 1024)} MB).`);
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    await run({ kind: 'file', name: file.name, bytes }, file.name.replace(/\.[^.]+$/, ''));
  };

  const patchRow = (key: string, patch: Partial<ImportRow>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const commit = () => {
    const result = applyImport(annotated, target);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    if (target.kind === 'existing') {
      const before = target.trip;
      updateTrip(before.id, () => result.trip);
      setStep({
        name: 'done',
        tripId: before.id,
        added: result.added,
        skipped: result.skipped,
        undo: before,
      });
    } else {
      insertTrip(result.trip);
      setStep({
        name: 'done',
        tripId: result.trip.id,
        added: result.added,
        skipped: result.skipped,
      });
    }
  };

  const undo = (before: Trip) => {
    // Put the trip back exactly as it was; a fresh updatedAt makes it sync as an edit.
    updateTrip(before.id, () => ({ ...before, updatedAt: new Date().toISOString() }));
    onClose();
  };

  return (
    <Dialog
      open
      onClose={() => {
        cancelRef.current();
        onClose();
      }}
      title={trip ? `Nhập vào “${trip.name}”` : 'Nhập lịch trình'}
      size={step.name === 'preview' || step.name === 'map' ? 'sm:max-w-6xl' : 'sm:max-w-lg'}
    >
      <div className="space-y-4 px-5 pt-3 pb-5">
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {step.name === 'source' && (
          <>
            <div>
              <label className={labelCls} htmlFor="import-paste">
                Dán nội dung — copy một vùng trong Google Sheet/Excel, hoặc văn bản lịch trình
              </label>
              <textarea
                id="import-paste"
                rows={6}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder={'Ngày 1 – 10/3\n8h Ăn sáng (50k)\n9h30 – 11h Hồ Xuân Hương'}
                className={`${inputCls} font-mono text-xs`}
              />
              <button
                type="button"
                className={`${btnPrimary} mt-2`}
                disabled={!pasted.trim()}
                onClick={() => void run({ kind: 'text', text: pasted }, 'Lịch trình nhập')}
              >
                <ClipboardPaste size={16} /> Đọc nội dung đã dán
              </button>
            </div>
            <div className="border-t border-slate-100 pt-4">
              <span className={labelCls}>Hoặc chọn file</span>
              <label className={`${btnSecondary} cursor-pointer`}>
                <FileUp size={16} /> Chọn file…
                <input
                  type="file"
                  className="sr-only"
                  accept={ACCEPTED_EXTENSIONS.join(',')}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void onFile(f);
                  }}
                />
              </label>
              <p className="mt-2 text-xs text-slate-500">
                .xlsx (Excel, Google Sheet → Tải xuống), .csv, .docx, .txt, .md, .json (cả file sao
                lưu của app). Tối đa 5 MB. File được đọc ngay trên máy này, không gửi đi đâu. Đọc
                chữ từ ảnh sẽ có ở bản sau.
              </p>
            </div>
          </>
        )}

        {step.name === 'reading' && (
          <div className="flex items-center justify-between gap-3 py-6">
            <span className="flex items-center gap-2 text-sm text-slate-600">
              <LoaderCircle size={18} className="animate-spin" /> Đang đọc…
            </span>
            <button type="button" className={btnSecondary} onClick={() => cancelRef.current()}>
              Hủy
            </button>
          </div>
        )}

        {step.name === 'map' && (
          <MapStep
            step={step}
            onSheet={(i) => openMap(step.source, i)}
            onChange={(plan) => setStep({ ...step, plan })}
            onBack={() => setStep({ name: 'source' })}
            onNext={() => {
              if (step.plan.hasHeader)
                rememberMapping(headerSignature(step.plan.rows[0]!), step.plan.mapping);
              showPreview(buildRows(step.source, { year, sheet: step.sheet, plan: step.plan }));
            }}
          />
        )}

        {step.name === 'preview' && (
          <>
            <fieldset className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
              <legend className="sr-only">Nhập vào đâu</legend>
              {trip && (
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={mode === 'existing'}
                    onChange={() => setMode('existing')}
                  />
                  Gộp vào chuyến này ({formatDateRange(trip.startDate, trip.endDate)}) — hoạt động
                  có sẵn giữ nguyên
                </label>
              )}
              {trip && mode === 'existing' && (
                <label className="ml-6 flex items-center gap-2 text-slate-600">
                  <input
                    type="checkbox"
                    checked={extend}
                    onChange={(e) => setExtend(e.target.checked)}
                  />
                  Nới ngày chuyến đi cho các dòng nằm ngoài
                </label>
              )}
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} />
                Tạo chuyến đi mới
              </label>
              {mode === 'new' && (
                <div className="ml-6 grid gap-2 sm:grid-cols-2">
                  <input
                    aria-label="Tên chuyến đi"
                    className={inputCls}
                    value={newName || label}
                    maxLength={MAX_NAME_LENGTH}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-slate-600">
                    Ngày 1 là
                    <input
                      type="date"
                      aria-label="Ngày bắt đầu"
                      className={inputCls}
                      value={newStart || defaultStart}
                      onChange={(e) => setNewStart(e.target.value)}
                    />
                  </label>
                </div>
              )}
            </fieldset>

            <PreviewTable rows={annotated} startDate={startForPreview} onChange={patchRow} />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-600">
                Sẽ nhập <strong>{placeable}</strong> / {annotated.length} dòng
                {annotated.length - placeable > 0 && ' — dòng bỏ chọn hoặc thiếu ngày sẽ bị bỏ qua'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setStep({ name: 'source' })}
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={placeable === 0}
                  onClick={commit}
                >
                  <Check size={16} /> Nhập {placeable} hoạt động
                </button>
              </div>
            </div>
          </>
        )}

        {step.name === 'done' && (
          <div className="space-y-3 py-2">
            <p className="text-sm text-slate-700">
              {step.added < 0
                ? 'Đã khôi phục chuyến đi từ file sao lưu.'
                : `Đã nhập ${step.added} hoạt động${step.skipped ? ` (bỏ qua ${step.skipped} dòng trùng/đầy ngày)` : ''}.`}{' '}
              Dữ liệu đã lưu trên máy và sẽ tự đồng bộ.
            </p>
            <div className="flex flex-wrap gap-2">
              {step.undo && (
                <button type="button" className={btnSecondary} onClick={() => undo(step.undo!)}>
                  <Undo2 size={16} /> Hoàn tác lần nhập
                </button>
              )}
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  onClose();
                  if (!trip || trip.id !== step.tripId) navigate(tripPath(step.tripId));
                }}
              >
                {trip && trip.id === step.tripId ? 'Xong' : 'Mở chuyến đi'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function MapStep({
  step,
  onSheet,
  onChange,
  onBack,
  onNext,
}: {
  step: Extract<Step, { name: 'map' }>;
  onSheet: (i: number) => void;
  onChange: (plan: TablePlan) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { plan, source, sheet } = step;
  const header = plan.hasHeader ? plan.rows[0]! : undefined;
  const samples = plan.rows.slice(plan.hasHeader ? 1 : 0, (plan.hasHeader ? 1 : 0) + 3);
  const hasTitle = plan.mapping.includes('title') || plan.mapping.includes('place');

  return (
    <div className="space-y-3">
      {source.sheets.length > 1 && (
        <label className="flex items-center gap-2 text-sm">
          Sheet
          <select
            className={inputCls}
            value={sheet}
            onChange={(e) => onSheet(Number(e.target.value))}
          >
            {source.sheets.map((s, i) => (
              <option key={i} value={i}>
                {s.name} ({s.rows.length} dòng)
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={plan.hasHeader}
          onChange={(e) => onChange({ ...plan, hasHeader: e.target.checked })}
        />
        Dòng đầu là tiêu đề cột
      </label>
      <p className="text-sm text-slate-600">Chọn ý nghĩa của từng cột (đã tự đoán, sửa nếu sai):</p>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="text-left text-sm">
          <thead className="bg-slate-50">
            <tr>
              {plan.mapping.map((f, i) => (
                <th key={i} className="min-w-36 px-2 py-2 align-top font-normal">
                  <span className="block truncate text-xs font-medium text-slate-500">
                    {header?.[i]?.trim() || `Cột ${colName(i)}`}
                  </span>
                  <select
                    aria-label={`Cột ${colName(i)}`}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-1.5 py-1"
                    value={f}
                    onChange={(e) => {
                      const field = e.target.value as ColumnField;
                      // Each field once: picking it here frees it elsewhere.
                      const mapping = plan.mapping.map((m, j) =>
                        j === i
                          ? field
                          : m === field && field !== 'ignore' && field !== 'note'
                            ? 'ignore'
                            : m,
                      );
                      onChange({ ...plan, mapping });
                    }}
                  >
                    {FIELDS.map((x) => (
                      <option key={x} value={x}>
                        {FIELD_LABEL[x]}
                      </option>
                    ))}
                  </select>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {samples.map((r, ri) => (
              <tr key={ri} className="border-t border-slate-100">
                {plan.mapping.map((_, i) => (
                  <td key={i} className="max-w-48 truncate px-2 py-1.5 text-slate-600">
                    {r[i] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!hasTitle && (
        <p className="text-sm text-amber-700">Chọn ít nhất một cột “Hoạt động” hoặc “Địa điểm”.</p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={btnSecondary} onClick={onBack}>
          Quay lại
        </button>
        <button type="button" className={btnPrimary} disabled={!hasTitle} onClick={onNext}>
          Xem trước
        </button>
      </div>
    </div>
  );
}
