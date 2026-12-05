import { MapPin, Search, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { DateInput } from '../../components/DateInput';
import { TimeInput } from '../../components/TimeInput';
import { useTimeFields } from '../../lib/useTimeFields';
import { labelCls } from '../../components/Dialog';
import { INPUT_CLS } from '../../components/ui';
import { MoneyInput } from '../../components/MoneyInput';
import { Sheet } from '../../components/Sheet';
import { formatDateVi, formatTimeRange, weekdayVi } from '../../lib/dates';
import { searchPlaces } from '../../lib/geo';
import { rowDate } from '../../lib/import/apply';
import { isMapsLink } from '../../lib/import/links';
import { readCost } from '../../lib/import/rows';
import { WARNING_TEXT, type ImportRow, type RowWarning } from '../../lib/import/types';
import { formatVnd } from '../../lib/money';
import type { ActivityCategory, Place } from '../../types/trip';
import { CATEGORIES } from '../itinerary/categories';
import { LinkCell } from './PreviewTable';

const PAGE = 200;
const DATE_WARNINGS: RowWarning[] = ['no-date', 'bad-date', 'year-guessed', 'out-of-range'];

/**
 * Import preview on phones (spec §5.6, UI-4): one card per row instead of the 80rem table —
 * tick box · name · date/time · place + coordinates · cost + paid · category · warnings.
 * Tapping a card opens a Sheet that edits every field of that row. Same rows and the same
 * `onChange(key, patch)` as the desktop PreviewTable — the dialog owns the data.
 */
export function PreviewCards({
  rows,
  startDate,
  onChange,
  editing,
  onEdit,
}: {
  rows: ImportRow[];
  startDate: string;
  onChange: (key: string, patch: Partial<ImportRow>) => void;
  /** Key of the row open in the edit Sheet — owned by the dialog, which keeps the cards
   *  (and so the Sheet and its draft) on screen until it closes, even across `lg` (B17). */
  editing: string | null;
  onEdit: (key: string | null) => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const row = editing ? rows.find((r) => r.key === editing) : undefined;

  return (
    <>
      <ul className="space-y-2" aria-label="Các dòng xem trước">
        {rows.slice(0, shown).map((r) => (
          <li key={r.key}>
            <RowCard row={r} startDate={startDate} onChange={onChange} onOpen={onEdit} />
          </li>
        ))}
      </ul>
      {rows.length > shown && (
        <Button
          variant="secondary"
          className="min-h-11 w-full"
          onClick={() => setShown((n) => n + PAGE)}
        >
          Hiện thêm {Math.min(PAGE, rows.length - shown)} dòng ({rows.length - shown} còn lại)
        </Button>
      )}
      {row && (
        <RowSheet
          // Fresh draft for each row opened.
          key={row.key}
          row={row}
          startDate={startDate}
          onSave={(patch) => onChange(row.key, patch)}
          onClose={() => onEdit(null)}
        />
      )}
    </>
  );
}

function RowCard({
  row: r,
  startDate,
  onChange,
  onOpen,
}: {
  row: ImportRow;
  startDate: string;
  onChange: (key: string, patch: Partial<ImportRow>) => void;
  onOpen: (key: string) => void;
}) {
  const date = rowDate(r, startDate);
  const time = formatTimeRange(r.startTime, r.endTime);
  const placeName = r.place?.name ?? r.placeText;
  // B13: a booking page or any other non-Maps link is not a place — "chưa có tọa độ" next
  // to it reads like something to fix. The coordinate chip needs a place name or a Maps link.
  const mapsLink = !!r.link && isMapsLink(r.link);
  return (
    <article
      data-testid="preview-card"
      className={`flex gap-1 rounded-card border bg-white py-2 pr-3 pl-1 ${
        r.include ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50'
      }`}
    >
      <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          aria-label={`Nhập dòng ${r.title}`}
          checked={r.include}
          onChange={(e) => onChange(r.key, { include: e.target.checked })}
          className="h-5 w-5 accent-brand-600"
        />
      </label>
      <button
        type="button"
        onClick={() => onOpen(r.key)}
        className={`min-w-0 flex-1 space-y-1 rounded-chip py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${r.include ? '' : 'opacity-60'}`}
      >
        <span className="sr-only">Sửa dòng: </span>
        <span className="block font-semibold break-words text-slate-800">
          {r.title.trim() || <span className="text-red-600">(chưa có tên)</span>}
        </span>
        <span className="block text-sm text-slate-600 tabular-nums">
          {date ? `${weekdayVi(date)} ${formatDateVi(date)}` : 'Chưa có ngày'}
          {time && ` · ${time}`}
        </span>
        {(placeName || mapsLink || r.place) && (
          <span className="flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
            {placeName && (
              <span className="flex min-w-0 items-center gap-1">
                <MapPin size={14} className="shrink-0 text-slate-500" />
                <span className="break-words">{placeName}</span>
              </span>
            )}
            {r.place ? (
              <Chip tone="emerald">có tọa độ</Chip>
            ) : (
              <Chip tone="amber">{mapsLink ? 'link Maps, chưa tọa độ' : 'chưa có tọa độ'}</Chip>
            )}
          </span>
        )}
        <span className="flex flex-wrap items-center gap-1.5 text-sm">
          {r.cost !== undefined && (
            <span className="font-medium text-slate-700 tabular-nums">{formatVnd(r.cost)}</span>
          )}
          {r.cost !== undefined && r.paid !== undefined && (
            <Chip tone={r.paid ? 'emerald' : 'slate'}>{r.paid ? 'đã trả' : 'chưa trả'}</Chip>
          )}
          <Chip tone="slate">{CATEGORIES[r.category].label}</Chip>
        </span>
        {r.warnings.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {r.warnings.map((w) => (
              <Chip key={w} tone="amber">
                <TriangleAlert size={12} aria-hidden="true" />
                {WARNING_TEXT[w]}
              </Chip>
            ))}
          </span>
        )}
      </button>
    </article>
  );
}

/** Every field of one row, edited on a draft: "Lưu" applies, ✕ / pull-down discards. */
function RowSheet({
  row,
  startDate,
  onSave,
  onClose,
}: {
  row: ImportRow;
  startDate: string;
  onSave: (patch: Partial<ImportRow>) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<ImportRow>(row);
  const [costText, setCostText] = useState(row.cost !== undefined ? String(row.cost) : '');
  const [lookup, setLookup] = useState<{
    status: 'loading' | 'done' | 'error';
    places: Place[];
  } | null>(null);
  const set = (patch: Partial<ImportRow>) => setDraft((d) => ({ ...d, ...patch }));
  const date = rowDate(draft, startDate) ?? '';

  const findPlace = async () => {
    const q = (draft.placeText || draft.title).trim();
    if (!q) return;
    setLookup({ status: 'loading', places: [] });
    try {
      setLookup({ status: 'done', places: await searchPlaces(q, AbortSignal.timeout(10_000)) });
    } catch {
      setLookup({ status: 'error', places: [] });
    }
  };

  const times = useTimeFields();
  const save = () => {
    if (times.blockSave()) return; // an unfinished time must not save the old one
    // Same cost rules as the table (readCost: "-", "miễn phí" → none; junk → warning).
    const c = readCost(costText);
    // The sheet edits an ANNOTATED row (annotateForTarget): 'duplicate' / 'out-of-range'
    // and a duplicate's auto-untick belong to the current target and are recomputed every
    // render. Writing them back would pin them to the raw row — switching the target
    // later would leave a row unticked with no visible reason (review PR UI-4).
    const warnings = draft.warnings.filter(
      (w) => w !== 'bad-cost' && w !== 'duplicate' && w !== 'out-of-range',
    );
    onSave({
      ...(draft.include !== row.include ? { include: draft.include } : {}),
      title: draft.title,
      date: draft.date,
      dayNumber: draft.dayNumber,
      startTime: draft.startTime,
      endTime: draft.startTime ? draft.endTime : undefined,
      placeText: draft.placeText,
      place: draft.place,
      link: draft.link,
      note: draft.note,
      cost: c.cost,
      paid: c.cost !== undefined ? draft.paid : undefined,
      category: draft.category,
      warnings: c.warning ? [...warnings, c.warning] : warnings,
    });
    onClose();
  };

  const field = `${INPUT_CLS} text-base sm:text-sm`;
  return (
    <Sheet open onClose={onClose} title="Sửa dòng">
      <div className="space-y-3">
        <div>
          <label className={labelCls} htmlFor="row-title">
            Hoạt động
          </label>
          <textarea
            id="row-title"
            rows={2}
            maxLength={500}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value.replace(/\s*\n\s*/g, ' ') })}
            className={`${field} resize-none ${draft.title.trim() ? '' : 'border-red-400'}`}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <label className={labelCls} htmlFor="row-date">
              Ngày
            </label>
            <DateInput
              id="row-date"
              value={date}
              allowEmpty
              showWeekday
              onChange={(iso) =>
                set({
                  date: iso || undefined,
                  dayNumber: undefined,
                  warnings: draft.warnings.filter((w) => !DATE_WARNINGS.includes(w)),
                })
              }
              className={field}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="row-start">
              Giờ bắt đầu
            </label>
            <TimeInput
              id="row-start"
              onValidityChange={times.track('row-start')}
              pickerTitle="Giờ bắt đầu"
              value={draft.startTime ?? ''}
              onChange={(v) =>
                set({
                  startTime: v || undefined,
                  warnings: draft.warnings.filter((w) => w !== 'bad-time'),
                })
              }
              className={field}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="row-end">
              Giờ kết thúc
            </label>
            <TimeInput
              id="row-end"
              onValidityChange={times.track('row-end')}
              pickerTitle="Giờ kết thúc"
              value={draft.endTime ?? ''}
              disabled={!draft.startTime}
              onChange={(v) => set({ endTime: v || undefined })}
              className={field}
            />
          </div>
        </div>

        <div>
          <span className={labelCls}>Địa điểm</span>
          {draft.place ? (
            <span className="flex items-center gap-1.5 rounded-chip bg-emerald-50 px-2.5 py-2 text-sm text-emerald-800">
              <MapPin size={14} className="shrink-0" />
              <span className="min-w-0 flex-1 break-words">{draft.place.name} · có tọa độ</span>
              <button
                type="button"
                aria-label="Bỏ tọa độ"
                onClick={() => set({ place: undefined })}
                className="flex h-9 w-9 items-center justify-center rounded-chip"
              >
                <X size={16} />
              </button>
            </span>
          ) : (
            <div className="flex gap-2">
              <textarea
                aria-label="Địa điểm"
                rows={2}
                maxLength={500}
                value={draft.placeText ?? ''}
                onChange={(e) =>
                  set({ placeText: e.target.value.replace(/\s*\n\s*/g, ' ') || undefined })
                }
                className={`${field} resize-none`}
              />
              <Button
                variant="secondary"
                className="min-h-11 shrink-0 px-3"
                aria-label="Tìm tọa độ"
                disabled={!(draft.placeText || draft.title).trim()}
                loading={lookup?.status === 'loading'}
                onClick={() => void findPlace()}
              >
                {lookup?.status !== 'loading' && <Search size={16} />}
              </Button>
            </div>
          )}
          {lookup && lookup.status !== 'loading' && (
            <div className="mt-1 rounded-btn border border-slate-200 bg-white text-sm">
              {lookup.status === 'error' && (
                <p className="px-3 py-2 text-red-600">Không tìm được, thử lại sau.</p>
              )}
              {lookup.status === 'done' && lookup.places.length === 0 && (
                <p className="px-3 py-2 text-slate-500">Không có kết quả.</p>
              )}
              {lookup.places.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    set({ place: p, placeText: p.name });
                    setLookup(null);
                  }}
                  className="block min-h-11 w-full px-3 py-2 text-left hover:bg-slate-50"
                >
                  <span className="font-medium">{p.name}</span>
                  {p.address && <span className="block text-xs text-slate-500">{p.address}</span>}
                </button>
              ))}
            </div>
          )}
          <LinkCell row={draft} onChange={(_key, patch) => set(patch)} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls} htmlFor="row-cost">
              Chi phí
            </label>
            <MoneyInput
              id="row-cost"
              value={costText}
              onChange={setCostText}
              placeholder="vd 150k"
              className={field}
            />
            {costText.trim() && (
              <label className="flex min-h-9 items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={draft.paid === true}
                  onChange={(e) => set({ paid: e.target.checked })}
                  className="h-4 w-4"
                />
                đã trả
              </label>
            )}
          </div>
          <div>
            <label className={labelCls} htmlFor="row-cat">
              Loại
            </label>
            <select
              id="row-cat"
              value={draft.category}
              onChange={(e) => set({ category: e.target.value as ActivityCategory })}
              className={field}
            >
              {(Object.keys(CATEGORIES) as ActivityCategory[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORIES[c].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls} htmlFor="row-note">
            Ghi chú
          </label>
          <textarea
            id="row-note"
            rows={3}
            maxLength={5000}
            value={draft.note ?? ''}
            onChange={(e) => set({ note: e.target.value || undefined })}
            className={`${field} resize-y`}
          />
        </div>

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.include}
            onChange={(e) => set({ include: e.target.checked })}
            className="h-5 w-5"
          />
          Nhập dòng này
        </label>

        <div className="sticky -bottom-4 -mx-5 flex gap-2 border-t border-slate-100 bg-white px-5 pt-3 pb-4">
          <Button variant="secondary" className="min-h-12 flex-1" onClick={onClose}>
            Hủy
          </Button>
          <Button className="min-h-12 flex-[2]" disabled={!draft.title.trim()} onClick={save}>
            Lưu dòng
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
