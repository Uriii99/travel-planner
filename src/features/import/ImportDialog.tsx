import { Check, ClipboardPaste, FileUp, LoaderCircle, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ConfirmDialog, Dialog, labelCls } from '../../components/Dialog';
import { btnPrimary, btnSecondary, INPUT_CLS } from '../../components/ui';
import { addDays, formatDateRange, isValidDate, todayInVietnam, weekdayVi } from '../../lib/dates';
import {
  annotateForTarget,
  applyImport,
  inferRange,
  assignDate,
  isPlaceable,
  reanchorRows,
  undoImport,
  type ImportTarget,
} from '../../lib/import/apply';
import { parseInWorker } from '../../lib/import/client';
import { headerSignature } from '../../lib/import/columns';
import { recallMapping, rememberMapping } from '../../lib/import/memory';
import {
  bestSheet,
  buildRows,
  describeSheets,
  planTable,
  type SheetInfo,
  type TablePlan,
} from '../../lib/import/pipeline';
import { ACCEPTED_EXTENSIONS } from '../../lib/import/sources/formats';
import {
  IMPORT_LIMITS,
  type ColumnField,
  type ColumnMapping,
  type ImportRow,
  type RowWarning,
  type SourceResult,
} from '../../lib/import/types';
import { navigate, tripPath } from '../../lib/router';
import { importTripJson } from '../../lib/tripBackup';
import { MAX_NAME_LENGTH } from '../../lib/tripValidation';
import { useTrips } from '../../store/trips';
import type { Trip } from '../../types/trip';
import { DateInput } from '../../components/DateInput';
import { htmlTableToTsv } from '../../lib/import/paste';
import { LG_QUERY, useMediaQuery } from '../../lib/useMediaQuery';
import { Button } from '../../components/Button';
import { ImportSteps, type ImportStepKey } from './ImportSteps';
import { PreviewCards } from './PreviewCards';
import { PreviewTable } from './PreviewTable';
import { summarizeImport, summaryLine } from './summary';

type TableSource = Extract<SourceResult, { kind: 'table' }>;
type RowFilter = 'all' | 'warn' | 'off';
type Step =
  | { name: 'source' }
  | { name: 'reading' }
  | {
      name: 'map';
      source: TableSource;
      sheet: number;
      plan: TablePlan;
      infos: SheetInfo[];
      /** The automatic guess, so only the user's own corrections are remembered. */
      guessed: ColumnMapping;
    }
  | { name: 'preview' }
  | {
      name: 'done';
      tripId: string;
      added: number;
      skipped: number;
      expensesAdded: number;
      undo?: Trip;
    };

type MapState = Extract<Step, { name: 'map' }>;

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
  paid: 'Đã thanh toán',
  payment: 'Thanh toán bằng',
  link: 'Link',
  ignore: '— Bỏ qua —',
};
const FIELDS = Object.keys(FIELD_LABEL) as ColumnField[];

/** Warnings that depend on the import target, not on the row itself (B18). */
const TARGET_WARNINGS: RowWarning[] = ['duplicate', 'out-of-range'];

// B10. Row keys are fresh on every build, so a rebuild is compared by position and content.
const content = (r: ImportRow) => JSON.stringify({ ...r, key: '' });
const sameRows = (a: ImportRow[], b: ImportRow[]) =>
  a.length > 0 && a.length === b.length && a.every((r, i) => content(r) === content(b[i]!));
/** Rows changed in ③ (edits, ticks, "Gán ngày") — ③ never adds, drops or reorders rows. */
const countEdits = (rows: ImportRow[], base: ImportRow[]) =>
  rows.filter((r, i) => base[i] === undefined || content(r) !== content(base[i])).length;
const colName = (i: number) =>
  String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');

/**
 * "Nhập lịch trình" (GĐ5): source → column mapping (tables) → editable preview → write.
 * Reading happens in a Web Worker on this device; the result is one ordinary trip edit
 * (insertTrip / updateTrip → IndexedDB of this user → sync queue). Mounted only while
 * open and lazy-loaded, so none of this is in the app shell.
 */
export default function ImportDialog({
  trip,
  onClose,
  defaultDate,
}: {
  trip?: Trip;
  onClose: () => void;
  /** "Nhập vào ngày này": undated rows get this day by default ("Gán ngày"). */
  defaultDate?: string;
}) {
  const { insertTrip, updateTrip } = useTrips();
  const year = Number((trip?.startDate ?? todayInVietnam()).slice(0, 4));
  const [step, setStep] = useState<Step>({ name: 'source' });
  const [error, setError] = useState<string | null>(null);
  const [pasted, setPasted] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  // B10: the rows as last built, before any edit in ③ — tells edits apart from the source.
  const [base, setBase] = useState<ImportRow[]>([]);
  const [discard, setDiscard] = useState<{ rows: ImportRow[]; edits: number } | null>(null);
  const [label, setLabel] = useState('Lịch trình nhập');
  const cancelRef = useRef<() => void>(() => {});
  // The column step of a table source, kept so ③ Xem trước can go back to ② Cột.
  const [mapStep, setMapStep] = useState<MapState | null>(null);
  const [filter, setFilterState] = useState<RowFilter>('all');
  // B15: a row changed while a filter is on stays listed until the filter changes —
  // re-ticking a row under "Bỏ chọn" (or fixing one under "Có cảnh báo") must not make it
  // vanish under the finger. Counts on the filter buttons stay exact.
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set());
  const setFilter = (f: RowFilter) => {
    setFilterState(f);
    setKept(new Set());
  };
  // Phones get cards + an edit sheet; the 80rem table stays for desktop (spec §5.6).
  const wide = useMediaQuery(LG_QUERY);

  // Target: merge into this trip (default when opened from a trip) or a new trip.
  const [mode, setMode] = useState<'existing' | 'new'>(trip ? 'existing' : 'new');
  const [extend, setExtend] = useState(false);
  const [newName, setNewName] = useState('');
  const [newStart, setNewStart] = useState('');
  // "Đã thanh toán" rows → also real expenses; on by default when the sheet has them.
  const [paidAsExpenses, setPaidAsExpenses] = useState(false);
  const [bulkDate, setBulkDate] = useState(defaultDate ?? '');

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
  // Only ticked rows: an unticked "to try" list stays undated (and out of the trip).
  const undatedKeys = new Set(
    annotated.filter((r) => r.include && !r.date && !r.dayNumber).map((r) => r.key),
  );
  const undated = undatedKeys.size;
  const paidRows = annotated.filter((r) => isPlaceable(r) && r.paid && r.cost).length;
  const startForPreview = target.kind === 'existing' ? target.trip.startDate : target.startDate;
  const counts = {
    all: annotated.length,
    warn: annotated.filter((r) => r.warnings.length > 0).length,
    off: annotated.filter((r) => !r.include).length,
  };
  // B17: the row open in the cards' edit Sheet. While it is open the cards stay even past
  // `lg` (rotating a tablet, widening the window): swapping to the table would close the
  // Sheet and lose its draft. Closing it brings the table back.
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const visible =
    filter === 'warn'
      ? annotated.filter((r) => r.warnings.length > 0 || kept.has(r.key))
      : filter === 'off'
        ? annotated.filter((r) => !r.include || kept.has(r.key))
        : annotated;
  const sheetOpen = editingKey !== null && visible.some((r) => r.key === editingKey);
  // Dry run of applyImport on exactly what "Nhập" would write (see summarizeImport).
  const targetKey =
    target.kind === 'existing'
      ? `e|${target.trip.id}|${target.trip.updatedAt}|${target.extend}`
      : `n|${target.name}|${target.startDate}`;
  const summary = useMemo(
    () => (step.name === 'preview' ? summarizeImport(annotated, target, { paidAsExpenses }) : null),
    // annotated/target are derived from these every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step.name, rows, targetKey, paidAsExpenses],
  );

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
      setStep({ name: 'done', tripId: restored.trip.id, added: -1, skipped: 0, expensesAdded: 0 });
      return;
    }
    if (src.kind === 'lines') {
      setMapStep(null); // text / documents: no column step (① → ③)
      showPreview(buildRows(src, { year }));
      return;
    }
    // Open the most plan-like sheet, not blindly the first one.
    const infos = describeSheets(src.sheets, year);
    openMap(src, bestSheet(infos), infos);
  };

  const openMap = (source: TableSource, sheet: number, infos: SheetInfo[]) => {
    const plan = planTable(source.sheets[sheet]!.rows, year);
    const guessed = plan.mapping;
    if (plan.hasHeader) plan.mapping = recallMapping(headerSignature(plan.rows[0]!), guessed);
    toMap({ name: 'map', source, sheet, plan, infos, guessed });
  };
  const toMap = (s: MapState) => {
    setMapStep(s);
    setStep(s);
  };
  const goStep = (to: ImportStepKey) => {
    if (to === 'source') setStep({ name: 'source' });
    else if (to === 'map' && mapStep) setStep(mapStep);
  };

  const showPreview = (built: ImportRow[]) => {
    if (built.length === 0) {
      setError('Không tìm thấy hoạt động nào trong nội dung này.');
      setStep({ name: 'source' });
      return;
    }
    // "Nhập vào ngày này": the pasted plan starts on the picked day, not the trip's first.
    const next = defaultDate ? reanchorRows(built, defaultDate) : built;
    // B10: back from ③ to ② / ① and forward again. Same content and the same column
    // mapping rebuild the very same rows (keys aside) — keep the ③ edits and settings.
    // Otherwise, with edits made, ask before dropping them.
    if (sameRows(next, base)) {
      setStep({ name: 'preview' });
      return;
    }
    const edits = countEdits(rows, base);
    if (edits > 0) {
      setDiscard({ rows: next, edits });
      return;
    }
    openPreview(next);
  };
  const openPreview = (rows: ImportRow[]) => {
    setBase(rows);
    setRows(rows);
    setPaidAsExpenses(rows.some((r) => r.paid === true && r.cost));
    setFilter('all');
    setStep({ name: 'preview' });
  };

  const onFile = async (file: File) => {
    // Images are refused by the reader with guidance (OCR is GĐ 8), so one cap for all.
    if (file.size > IMPORT_LIMITS.fileBytes) {
      setError('File quá lớn (tối đa 5 MB).');
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    await run({ kind: 'file', name: file.name, bytes }, file.name.replace(/\.[^.]+$/, ''));
  };

  const patchRow = (key: string, patch: Partial<ImportRow>) => {
    if (filter !== 'all') setKept((k) => (k.has(key) ? k : new Set(k).add(key)));
    // B18: editors see ANNOTATED rows, whose 'duplicate' / 'out-of-range' belong to the
    // current target and are recomputed every render (annotateForTarget). Written back,
    // they would pin to the raw row: a duplicate stops being auto-unticked and a later
    // target change keeps a stale warning. Stripped here, for every editor at once.
    const clean = patch.warnings
      ? { ...patch, warnings: patch.warnings.filter((w) => !TARGET_WARNINGS.includes(w)) }
      : patch;
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...clean } : r)));
  };

  const commit = () => {
    const result = applyImport(annotated, target, { paidAsExpenses });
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
        expensesAdded: result.expensesAdded,
        undo: before,
      });
    } else {
      insertTrip(result.trip);
      setStep({
        name: 'done',
        tripId: result.trip.id,
        added: result.added,
        skipped: result.skipped,
        expensesAdded: result.expensesAdded,
      });
    }
  };

  const undo = (before: Trip) => {
    // Content back as it was, at the current version (see undoImport) → syncs as an edit.
    updateTrip(before.id, undoImport(before));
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
      size={step.name === 'preview' || step.name === 'map' ? 'sm:max-w-6xl' : 'sm:max-w-md'}
    >
      <div className="space-y-4">
        {step.name !== 'done' && (
          <ImportSteps
            current={step.name === 'map' ? 'map' : step.name === 'preview' ? 'preview' : 'source'}
            hasColumns={step.name === 'preview' ? mapStep !== null : true}
            onGo={goStep}
          />
        )}
        {error && (
          <p role="alert" className="rounded-chip bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {step.name === 'source' && (
          <>
            <div>
              <label className={labelCls} htmlFor="import-paste">
                Dán nội dung
              </label>
              <p className="mb-1.5 text-xs text-pretty text-slate-500">
                Copy một vùng trong Google Sheet/Excel, hoặc văn bản lịch trình.
              </p>
              <textarea
                id="import-paste"
                rows={6}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                onPaste={(e) => {
                  // Cells hyperlinked in Google Sheets/Excel: the links exist only in the
                  // HTML flavour of the clipboard — keep them (read as data, never rendered).
                  const tsv = htmlTableToTsv(e.clipboardData.getData('text/html'));
                  if (!tsv) return;
                  e.preventDefault();
                  const el = e.currentTarget;
                  const { selectionStart: a, selectionEnd: b, value } = el;
                  setPasted(value.slice(0, a) + tsv + value.slice(b));
                }}
                placeholder={'Ngày 1 – 10/3\n8h Ăn sáng (50k)\n9h30 – 11h Hồ Xuân Hương'}
                className={`${INPUT_CLS} font-mono text-xs`}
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
                lưu của app). Tối đa 5 MB. File được đọc ngay trên máy này, không gửi đi đâu. Lịch
                trình là ảnh? Copy chữ trong ảnh (Google Lens / Live Text) rồi dán vào ô trên.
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
            onSheet={(i) => openMap(step.source, i, step.infos)}
            onChange={(plan) => toMap({ ...step, plan })}
            onBack={() => setStep({ name: 'source' })}
            onNext={() => {
              if (step.plan.hasHeader)
                rememberMapping(
                  headerSignature(step.plan.rows[0]!),
                  step.plan.mapping,
                  step.guessed,
                );
              // A workbook of several trips: the sheet name ("Đà Lạt 012026") names the trip.
              if (step.source.sheets.length > 1) setLabel(step.source.sheets[step.sheet]!.name);
              showPreview(buildRows(step.source, { year, sheet: step.sheet, plan: step.plan }));
            }}
          />
        )}

        {step.name === 'preview' && (
          <>
            {/* min-w-0 here and grid-cols-1 below: a fieldset and an auto grid column both
                grow to their content by default — the "Ngày 1 là" row pushed them past a
                phone's edge, cutting the weekday off. */}
            <fieldset className="min-w-0 space-y-2 rounded-card bg-slate-50 p-3 text-sm">
              <legend className="sr-only">Nhập vào đâu</legend>
              {trip && (
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={mode === 'existing'}
                    onChange={() => setMode('existing')}
                  />
                  Gộp vào kế hoạch này ({formatDateRange(trip.startDate, trip.endDate)}) — hoạt động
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
                  Nới ngày kế hoạch cho các dòng nằm ngoài
                </label>
              )}
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} />
                Tạo kế hoạch mới
              </label>
              {mode === 'new' && (
                <div className="ml-6 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-end">
                  <input
                    aria-label="Tên kế hoạch"
                    className={INPUT_CLS}
                    value={newName || label}
                    maxLength={MAX_NAME_LENGTH}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  {/* The weekday beside the label, not the field (as #107's BookingForm):
                      label + field + weekday on one row cut the date on a 320px phone. */}
                  <div className="text-slate-600">
                    <div className="flex items-baseline justify-between gap-2">
                      {/* A real label: tapping "Ngày 1 là" still focuses the date. */}
                      <label htmlFor="imp-start">Ngày 1 là</label>
                      {isValidDate(newStart || defaultStart) && (
                        <span className="text-xs text-slate-500">
                          {weekdayVi(newStart || defaultStart)}
                        </span>
                      )}
                    </div>
                    <DateInput
                      id="imp-start"
                      aria-label="Ngày bắt đầu"
                      className={INPUT_CLS}
                      value={newStart || defaultStart}
                      onChange={setNewStart}
                    />
                  </div>
                </div>
              )}
              {annotated.some((r) => r.paid !== undefined) && (
                <label className="flex items-center gap-2 border-t border-slate-200 pt-2">
                  <input
                    type="checkbox"
                    checked={paidAsExpenses}
                    onChange={(e) => setPaidAsExpenses(e.target.checked)}
                  />
                  {/* One span: in a flex label each bare text/strong node became its own
                      column on a phone. */}
                  <span>
                    Ghi các khoản <strong>đã thanh toán</strong> vào Chi tiêu ({paidRows} khoản) —
                    khoản chưa trả chỉ là chi phí dự kiến
                  </span>
                </label>
              )}
            </fieldset>

            {undated > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-chip bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <span>
                  {undated} dòng đang chọn chưa có ngày (vd đặt chỗ mua trước ngày đi). Gán ngày cho
                  các dòng này:
                </span>
                <span className="w-44">
                  <DateInput
                    aria-label="Ngày cho các dòng chưa có ngày"
                    value={bulkDate || startForPreview}
                    onChange={setBulkDate}
                    className="rounded-btn border border-amber-300 bg-white px-1.5 py-1"
                  />
                </span>
                {/* The weekday outside the fixed-width box (as #107): inside it took the room
                    the date needs — "20/12/202" on a phone. */}
                {isValidDate(bulkDate || startForPreview) && (
                  <span className="text-xs">{weekdayVi(bulkDate || startForPreview)}</span>
                )}
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() =>
                    setRows((rs) => assignDate(rs, bulkDate || startForPreview, undatedKeys))
                  }
                >
                  Gán ngày
                </button>
              </div>
            )}

            {rows.length >= IMPORT_LIMITS.rows && (
              // Every reader stops at the cap (review PR #13): say so instead of
              // silently dropping the rest of a long file.
              <p
                role="status"
                className="rounded-chip bg-amber-50 px-3 py-2 text-sm text-amber-800"
              >
                Chỉ đọc {IMPORT_LIMITS.rows} dòng đầu — phần sau của file chưa được nhập. Tách file
                thành nhiều phần nếu cần nhập hết.
              </p>
            )}

            {/* Quick filters (spec §5.6): fix the flagged rows first, on cards and table alike. */}
            <div role="group" aria-label="Lọc dòng" className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'Tất cả'],
                  ['warn', 'Có cảnh báo'],
                  ['off', 'Bỏ chọn'],
                ] as const
              ).map(([key, text]) => (
                <Button
                  key={key}
                  variant={filter === key ? 'primary' : 'secondary'}
                  aria-pressed={filter === key}
                  className="min-h-10 rounded-full px-3"
                  onClick={() => setFilter(key)}
                >
                  <span className="tabular-nums">{`${text} ${counts[key]}`}</span>
                </Button>
              ))}
            </div>

            {visible.length === 0 ? (
              <p className="rounded-card border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
                {filter === 'warn' ? 'Không còn dòng nào có cảnh báo.' : 'Không có dòng bỏ chọn.'}{' '}
                <button
                  type="button"
                  className="font-medium text-brand-700"
                  onClick={() => setFilter('all')}
                >
                  Xem tất cả
                </button>
              </p>
            ) : wide && !sheetOpen ? (
              <PreviewTable rows={visible} startDate={startForPreview} onChange={patchRow} />
            ) : (
              <PreviewCards
                rows={visible}
                startDate={startForPreview}
                onChange={patchRow}
                editing={editingKey}
                onEdit={setEditingKey}
              />
            )}

            {/* Docked at the bottom of the dialog: what will be written, then the buttons. */}
            <div className="sticky -bottom-4 -mx-5 space-y-2 border-t border-slate-100 bg-white px-5 pt-3 pb-4">
              <p className="text-sm text-slate-700" role="status" data-testid="import-summary">
                {summary?.ok ? (
                  summaryLine(summary)
                ) : (
                  <span className="text-amber-700">
                    {summary?.error ?? 'Chưa chọn dòng nào hợp lệ để nhập.'}
                  </span>
                )}
                {annotated.length - placeable > 0 && (
                  <span className="block text-xs text-slate-500">
                    {annotated.length - placeable} dòng bỏ chọn hoặc thiếu ngày sẽ không nhập.
                  </span>
                )}
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  variant="secondary"
                  className="min-h-11"
                  onClick={() => goStep(mapStep ? 'map' : 'source')}
                >
                  Quay lại
                </Button>
                <Button className="min-h-11" disabled={!summary?.ok} onClick={commit}>
                  <Check size={16} /> Nhập {summary?.ok ? summary.activities : placeable} hoạt động
                </Button>
              </div>
            </div>
          </>
        )}

        <ConfirmDialog
          open={discard !== null}
          title={`Bỏ ${discard?.edits ?? 0} chỗ đã sửa?`}
          message={
            <>
              Cột hoặc nội dung đã đổi nên các dòng được đọc lại từ đầu — {discard?.edits ?? 0} dòng
              đã sửa ở bước Xem trước sẽ mất. Muốn giữ: bấm Hủy, đặt lại như cũ rồi Xem trước.
            </>
          }
          confirmLabel="Bỏ và xem trước"
          onConfirm={() => discard && openPreview(discard.rows)}
          onClose={() => {
            setDiscard(null);
            // Asked while reading from ①: back to ①, not a spinner that never ends.
            setStep((s) => (s.name === 'reading' ? { name: 'source' } : s));
          }}
        />

        {step.name === 'done' && (
          <div className="space-y-3 py-2">
            <p className="text-sm text-slate-700">
              {step.added < 0
                ? 'Đã khôi phục kế hoạch từ file sao lưu.'
                : `Đã nhập ${step.added} hoạt động${step.expensesAdded ? ` và ${step.expensesAdded} khoản chi đã thanh toán` : ''}${step.skipped ? ` (bỏ qua ${step.skipped} dòng trùng/đầy ngày)` : ''}.`}{' '}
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
                {trip && trip.id === step.tripId ? 'Xong' : 'Mở kế hoạch'}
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
  const { plan, source, sheet, infos } = step;
  const header = plan.hasHeader ? plan.rows[0]! : undefined;
  const samples = plan.rows
    .slice(plan.hasHeader ? 1 : 0)
    .filter((r) => r.some((c) => c.trim() && !/^(true|false)$/i.test(c.trim())))
    .slice(0, 4);
  const hasTitle = plan.mapping.includes('title') || plan.mapping.includes('place');
  const summary = infos[sheet]?.summary ?? false;

  return (
    <div className="space-y-3">
      {source.sheets.length > 1 && (
        <label className="flex items-center gap-2 text-sm">
          Sheet
          <select
            className={INPUT_CLS}
            value={sheet}
            onChange={(e) => onSheet(Number(e.target.value))}
          >
            {source.sheets.map((s, i) => (
              <option key={i} value={i}>
                {s.name} — {infos[i]?.contentRows ?? s.rows.length} dòng
                {infos[i]?.summary ? ' (bảng thống kê)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {summary && (
        <p role="alert" className="rounded-chip bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Sheet này là <strong>bảng thống kê theo tháng</strong> (chỉ có số tổng), không có từng
          hoạt động hay khoản chi để nhập — chọn sheet khác.
        </p>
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
      <div className="overflow-x-auto rounded-card border border-slate-200">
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
                    className="mt-1 w-full rounded-btn border border-field bg-white px-1.5 py-1"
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
        <button
          type="button"
          className={btnPrimary}
          disabled={!hasTitle || summary}
          onClick={onNext}
        >
          Xem trước
        </button>
      </div>
    </div>
  );
}
