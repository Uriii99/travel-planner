import { Link2, LoaderCircle, MapPin, Search, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DateInput } from '../../components/DateInput';
import { TimeInput } from '../../components/TimeInput';
import {
  GeoError,
  PHOTON_PARTIAL_NOTE,
  PHOTON_SLOW_MSG,
  placeFromMapsLink,
  searchPlaces,
} from '../../lib/geo';
import { cleanUrl, isMapsLink, isShortMapsLink, placeFromLink } from '../../lib/import/links';
import { rowDate } from '../../lib/import/apply';
import { readCost } from '../../lib/import/rows';
import { WARNING_TEXT, type ImportRow } from '../../lib/import/types';
import { formatVnd } from '../../lib/money';
import type { ActivityCategory, Place } from '../../types/trip';
import { CATEGORIES } from '../itinerary/categories';

const PAGE = 200;

/** "Chi phí" text → patch (readCost: "-", "miễn phí" → none; junk → a warning). */
function costPatch(r: ImportRow, text: string): Partial<ImportRow> {
  const c = readCost(text);
  const warnings = r.warnings.filter((w) => w !== 'bad-cost');
  return { cost: c.cost, warnings: c.warning ? [...warnings, c.warning] : warnings };
}
// border-field: these are form controls (F25, WCAG 1.4.11 ≥ 3:1) — slate-200 was ~1.2:1.
const cell = 'w-full rounded-chip border border-field bg-white px-1.5 py-1 text-sm';

/**
 * Editable preview of imported rows. Every edit goes through `onChange` (the parent keeps
 * the rows); nothing is saved until the user presses "Nhập". Rendered as plain React
 * text — imported content is never injected as HTML.
 */
export function PreviewTable({
  rows,
  startDate,
  onChange,
}: {
  rows: ImportRow[];
  /** Trip start used to show "Ngày N" rows as a real date. */
  startDate: string;
  onChange: (key: string, patch: Partial<ImportRow>) => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const [costDraft, setCostDraft] = useState<Record<string, string>>({});
  const [lookup, setLookup] = useState<{
    key: string;
    status: 'loading' | 'done' | 'error';
    places: Place[];
  } | null>(null);

  const findPlace = async (r: ImportRow) => {
    const q = (r.placeText || r.title).trim();
    if (!q) return;
    setLookup({ key: r.key, status: 'loading', places: [] });
    try {
      const places = await searchPlaces(q, AbortSignal.timeout(10_000));
      setLookup({ key: r.key, status: 'done', places });
    } catch {
      setLookup({ key: r.key, status: 'error', places: [] });
    }
  };

  /** Cost texts typed but not committed yet (B14, below). */
  const pending = useRef(new Map<string, string>());
  const commitCost = (r: ImportRow) => {
    const draft = costDraft[r.key];
    if (draft === undefined) return;
    pending.current.delete(r.key);
    onChange(r.key, costPatch(r, draft));
  };

  // B14: a cost typed but not committed yet (no blur) is written when the table goes away —
  // crossing the `lg` breakpoint (rotating a tablet, resizing) swaps it for the cards, and
  // the half-typed number used to vanish. Same rules as a blur.
  const latest = useRef({ rows, onChange });
  useEffect(() => {
    latest.current = { rows, onChange };
  });
  useEffect(() => {
    const typed = pending.current;
    return () => {
      const { rows, onChange } = latest.current;
      for (const [key, text] of typed) {
        const r = rows.find((x) => x.key === key);
        if (r) onChange(key, costPatch(r, text));
      }
    };
  }, []);

  return (
    <div className="overflow-x-auto rounded-card border border-slate-200">
      {/* Fixed column widths: with auto layout the one width-less column ("Hoạt động") got
          whatever was left — two letters. The name now comes first and is the widest; the
          table scrolls sideways instead of squeezing. */}
      <table className="w-full min-w-[80rem] table-fixed text-left text-sm">
        <colgroup>
          <col className="w-10" />
          <col className="w-[17rem]" />
          <col className="w-40" />
          <col className="w-32" />
          <col className="w-60" />
          <col className="w-32" />
          <col className="w-32" />
          <col className="w-48" />
        </colgroup>
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-2 py-2">
              <span className="sr-only">Chọn</span>
            </th>
            <th className="px-1 py-2">Hoạt động</th>
            <th className="px-1 py-2">Ngày</th>
            <th className="px-1 py-2">Giờ</th>
            <th className="px-1 py-2">Địa điểm</th>
            <th className="px-1 py-2">Chi phí</th>
            <th className="px-1 py-2">Loại</th>
            <th className="px-1 py-2">Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, shown).map((r) => {
            const date = rowDate(r, startDate) ?? '';
            const costText = costDraft[r.key] ?? (r.cost !== undefined ? String(r.cost) : '');
            return (
              <tr
                key={r.key}
                className={`border-t border-slate-100 align-top ${r.include ? '' : 'bg-slate-50 text-slate-500'}`}
              >
                <td className="px-2 py-1.5">
                  <input
                    type="checkbox"
                    aria-label={`Nhập dòng ${r.title}`}
                    checked={r.include}
                    onChange={(e) => onChange(r.key, { include: e.target.checked })}
                    className="mt-1.5 h-4 w-4"
                  />
                </td>
                <td className="px-1 py-1.5">
                  <textarea
                    aria-label="Hoạt động"
                    value={r.title}
                    rows={2}
                    maxLength={500}
                    onChange={(e) =>
                      onChange(r.key, { title: e.target.value.replace(/\s*\n\s*/g, ' ') })
                    }
                    className={`${cell} resize-none ${r.title.trim() ? '' : 'border-red-300'}`}
                  />
                </td>
                <td className="px-1 py-1.5">
                  <DateInput
                    aria-label="Ngày"
                    value={date}
                    allowEmpty
                    onChange={(iso) =>
                      onChange(r.key, {
                        date: iso || undefined,
                        dayNumber: undefined,
                        warnings: r.warnings.filter(
                          (w) =>
                            !['no-date', 'bad-date', 'year-guessed', 'out-of-range'].includes(w),
                        ),
                      })
                    }
                    className={cell}
                  />
                  {r.warnings.length > 0 && (
                    <ul className="mt-1 space-y-0.5">
                      {r.warnings.map((w) => (
                        <li key={w} className="flex items-center gap-1 text-caption text-amber-700">
                          <TriangleAlert size={11} className="shrink-0" />
                          {WARNING_TEXT[w]}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td className="px-1 py-1.5">
                  <div className="flex flex-col gap-1">
                    <TimeInput
                      aria-label="Giờ bắt đầu"
                      pickerTitle="Giờ bắt đầu"
                      value={r.startTime ?? ''}
                      onChange={(v) =>
                        onChange(r.key, {
                          startTime: v || undefined,
                          endTime: v ? r.endTime : undefined,
                          warnings: r.warnings.filter((w) => w !== 'bad-time'),
                        })
                      }
                      className={cell}
                    />
                    <TimeInput
                      aria-label="Giờ kết thúc"
                      pickerTitle="Giờ kết thúc"
                      value={r.endTime ?? ''}
                      disabled={!r.startTime}
                      onChange={(v) => onChange(r.key, { endTime: v || undefined })}
                      className={cell}
                    />
                  </div>
                </td>
                <td className="px-1 py-1.5">
                  {r.place ? (
                    <span
                      title={`${r.place.lat.toFixed(5)}, ${r.place.lng.toFixed(5)}`}
                      className="flex items-center gap-1 rounded-chip bg-emerald-50 px-1.5 py-1 text-xs text-emerald-800"
                    >
                      <MapPin size={12} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{r.place.name}</span>
                      <button
                        type="button"
                        aria-label="Bỏ tọa độ"
                        onClick={() => onChange(r.key, { place: undefined })}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ) : (
                    <div className="flex gap-1">
                      <textarea
                        aria-label="Địa điểm"
                        value={r.placeText ?? ''}
                        rows={2}
                        maxLength={500}
                        onChange={(e) =>
                          onChange(r.key, {
                            placeText: e.target.value.replace(/\s*\n\s*/g, ' ') || undefined,
                          })
                        }
                        className={`${cell} resize-none`}
                      />
                      <button
                        type="button"
                        title="Tìm tọa độ (Photon)"
                        aria-label="Tìm tọa độ"
                        disabled={!(r.placeText || r.title).trim()}
                        onClick={() => void findPlace(r)}
                        className="shrink-0 rounded-chip border border-slate-200 px-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                      >
                        {lookup?.key === r.key && lookup.status === 'loading' ? (
                          <LoaderCircle size={14} className="animate-spin" />
                        ) : (
                          <Search size={14} />
                        )}
                      </button>
                    </div>
                  )}
                  {lookup?.key === r.key && lookup.status !== 'loading' && (
                    <div className="mt-1 rounded-chip border border-slate-200 bg-white text-xs shadow-sm">
                      {lookup.status === 'error' && (
                        <p className="px-2 py-1 text-red-600">Không tìm được, thử lại sau.</p>
                      )}
                      {lookup.status === 'done' && lookup.places.length === 0 && (
                        <p className="px-2 py-1 text-slate-500">Không có kết quả.</p>
                      )}
                      {lookup.places.map((p, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            onChange(r.key, { place: p, placeText: p.name });
                            setLookup(null);
                          }}
                          className="block w-full px-2 py-1 text-left hover:bg-slate-50"
                        >
                          <span className="font-medium">{p.name}</span>
                          {p.address && <span className="block text-slate-500">{p.address}</span>}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setLookup(null)}
                        className="block w-full border-t border-slate-100 px-2 py-1 text-left text-slate-500"
                      >
                        Đóng
                      </button>
                    </div>
                  )}
                  <LinkCell row={r} onChange={onChange} />
                </td>
                <td className="px-1 py-1.5">
                  <input
                    aria-label="Chi phí"
                    inputMode="decimal"
                    value={costText}
                    placeholder="vd 150k"
                    onChange={(e) => {
                      pending.current.set(r.key, e.target.value);
                      setCostDraft((d) => ({ ...d, [r.key]: e.target.value }));
                    }}
                    onBlur={() => commitCost(r)}
                    className={cell}
                  />
                  {r.cost !== undefined && (
                    <span className="text-caption text-emerald-700">{formatVnd(r.cost)}</span>
                  )}
                  {r.cost !== undefined && (
                    <label className="mt-0.5 flex items-center gap-1 text-caption text-slate-500">
                      <input
                        type="checkbox"
                        checked={r.paid === true}
                        onChange={(e) => onChange(r.key, { paid: e.target.checked })}
                        className="h-3 w-3"
                      />
                      đã trả
                    </label>
                  )}
                </td>
                <td className="px-1 py-1.5">
                  <select
                    aria-label="Loại"
                    value={r.category}
                    onChange={(e) =>
                      onChange(r.key, { category: e.target.value as ActivityCategory })
                    }
                    className={cell}
                  >
                    {(Object.keys(CATEGORIES) as ActivityCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORIES[c].label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-1 py-1.5">
                  <textarea
                    aria-label="Ghi chú"
                    value={r.note ?? ''}
                    rows={2}
                    maxLength={5000}
                    onChange={(e) => onChange(r.key, { note: e.target.value || undefined })}
                    className={`${cell} resize-y`}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="w-full border-t border-slate-200 py-2 text-sm font-medium text-brand-700"
        >
          Hiện thêm {Math.min(PAGE, rows.length - shown)} dòng ({rows.length - shown} còn lại)
        </button>
      )}
    </div>
  );
}

const keepWarnings = (r: ImportRow) => r.warnings.filter((w) => w !== 'bad-link');

/**
 * The row's link: shows whether it is a Google Maps link and whether coordinates were
 * found, lets the user paste/fix it (http/https only — `cleanUrl`), and resolves a short
 * maps.app.goo.gl link on request through the app's own /api/geo/resolve (same as the
 * activity form). A place that came from the old link follows the new one.
 */
export function LinkCell({
  row: r,
  onChange,
}: {
  row: ImportRow;
  onChange: (key: string, patch: Partial<ImportRow>) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const [resolving, setResolving] = useState<'idle' | 'loading' | 'error'>('idle');
  // Our own message when there is one ("dịch vụ bản đồ đang chậm, thử lại…"), like PlaceField.
  const [resolveError, setResolveError] = useState('');
  // Issue #2: a link without coordinates and no sure match → choose here. `what` = the
  // link's name AND address (issue #59: never "only a name" when there is an address).
  const [choices, setChoices] = useState<{
    places: Place[];
    what: string;
    /** Photon did not answer every lookup: the best match may be missing. */
    partial?: boolean;
  } | null>(null);
  const placeFromOldLink = !!r.place && r.place.mapsUrl === r.link;

  const commit = () => {
    if (draft === null) return;
    const text = draft.trim();
    if (!text) {
      setDraft(null);
      setBad(false);
      onChange(r.key, {
        link: undefined,
        place: placeFromOldLink ? undefined : r.place,
        warnings: keepWarnings(r),
      });
      return;
    }
    const url = cleanUrl(text);
    if (!url) {
      setBad(true);
      return;
    }
    setDraft(null);
    setBad(false);
    const fromLink = placeFromLink(url, r.placeText ?? '', r.title);
    onChange(r.key, {
      link: url,
      place: fromLink ?? (placeFromOldLink ? undefined : r.place),
      warnings: keepWarnings(r),
    });
  };

  const resolve = async () => {
    if (!r.link) return;
    setResolving('loading');
    try {
      const found = await placeFromMapsLink(r.link, r.title, AbortSignal.timeout(10_000));
      setResolving('idle');
      if (!('place' in found) && found.partial && found.candidates.length === 0) {
        // Photon did not answer: "thử lại sau", with the retry button (no map here to pin on).
        // An earlier attempt's suggestions go: never shown next to this error (PR #60 review).
        setChoices(null);
        setResolveError(PHOTON_SLOW_MSG);
        setResolving('error');
        return;
      }
      if ('place' in found) {
        setChoices(null);
        onChange(r.key, { place: { ...found.place, name: r.placeText || found.place.name } });
      } else {
        setChoices({
          places: found.candidates,
          what: found.address ? `${found.query}, ${found.address}` : found.query,
          partial: found.partial,
        });
      }
    } catch (e) {
      setChoices(null);
      setResolveError(e instanceof GeoError ? e.message : '');
      setResolving('error');
    }
  };

  const link = r.link;
  const maps = !!link && isMapsLink(link);
  return (
    <div className="mt-1">
      <div className="flex items-center gap-1">
        <Link2 size={12} className="shrink-0 text-slate-500" />
        <input
          aria-label="Link Google Maps"
          aria-invalid={bad || undefined}
          placeholder="Dán link Google Maps"
          value={draft ?? link ?? ''}
          maxLength={2000}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
          className={`w-full min-w-0 rounded border px-1 py-0.5 text-caption ${bad ? 'border-red-300 text-red-600' : 'border-slate-200'}`}
        />
        {link && /^https?:\/\//i.test(link) && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer noopener"
            className="shrink-0 text-caption font-medium text-brand-700"
          >
            Mở
          </a>
        )}
      </div>
      {bad && <p className="text-caption text-red-600">Chỉ nhận link http:// hoặc https://</p>}
      {!bad && maps && r.place && (
        <p className="text-caption text-emerald-700">Google Maps · có tọa độ — hiện trên bản đồ</p>
      )}
      {!bad && maps && !r.place && isShortMapsLink(link) && (
        <p className="flex flex-wrap items-center gap-1 text-caption text-amber-700">
          Link rút gọn — chưa có tọa độ
          <button
            type="button"
            onClick={() => void resolve()}
            disabled={resolving === 'loading'}
            className="font-medium text-brand-700 disabled:opacity-50"
          >
            {resolving === 'loading' ? 'Đang lấy…' : 'Lấy tọa độ'}
          </button>
          {resolving === 'error' && (
            <span className="text-red-600">· {resolveError || 'không lấy được'}</span>
          )}
        </p>
      )}
      {!bad && maps && !r.place && !isShortMapsLink(link) && (
        // Issue #2: a link without coordinates — located by its name/address on request.
        <p className="flex flex-wrap items-center gap-1 text-caption text-amber-700">
          Google Maps · link chưa có tọa độ
          <button
            type="button"
            onClick={() => void resolve()}
            disabled={resolving === 'loading'}
            className="font-medium text-brand-700 disabled:opacity-50"
          >
            {resolving === 'loading' ? 'Đang tìm…' : 'Tìm vị trí'}
          </button>
          {resolving === 'error' && (
            <span className="text-red-600">· {resolveError || 'không lấy được'}</span>
          )}
        </p>
      )}
      {!bad && maps && !r.place && choices && (
        <div className="mt-0.5 text-caption" data-testid="link-choices">
          {choices.places.length > 0 ? (
            <>
              <p className="text-amber-700">
                {choices.partial && `${PHOTON_PARTIAL_NOTE} `}
                Chưa chắc vị trí của “{choices.what}” — chọn đúng nơi:
              </p>
              <ul className="mt-0.5 space-y-0.5">
                {choices.places.map((p) => (
                  <li key={`${p.lat}|${p.lng}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setChoices(null);
                        onChange(r.key, { place: { ...p, name: r.placeText || p.name } });
                      }}
                      className="w-full rounded border border-slate-200 px-1.5 py-1 text-left hover:bg-brand-50"
                    >
                      <span className="font-medium">{p.name}</span>
                      {p.address && <span className="text-slate-500"> · {p.address}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-amber-700">
              Không tìm được vị trí của “{choices.what}” từ link — tìm theo tên ở ô Địa điểm (nút
              🔍), hoặc sau khi nhập: Sửa hoạt động → dán lại link vào ô Địa điểm → Ghim trên bản đồ
              (giữ tên, địa chỉ và link).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
