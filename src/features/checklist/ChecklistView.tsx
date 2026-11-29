import { Check, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { inputCls } from '../../components/Dialog';
import {
  addChecklistItem,
  applyChecklistTemplate,
  checklistToTemplateItems,
  deleteChecklistItem,
  missingTemplateItems,
  roomFor,
  updateChecklistItem,
} from '../../store/tripOps';
import {
  loadTemplates,
  removeTemplate,
  saveTemplate,
  templateError,
  useTemplates,
} from '../../store/templates';
import { useTrips } from '../../store/trips';
import type { ChecklistItem, Trip } from '../../types/trip';
import { LIMITS } from '../../types/tripSchema';

const NO_GROUP = 'Khác';
/** Server cap per template (templateSchema) — the save button says so instead of a 400. */
const MAX_TEMPLATE_ITEMS = 200;

/**
 * Packing checklist with groups + reusable templates (GĐ4). Items are trip data: every
 * change is a pure trip mutation → store → IndexedDB → sync queue, so it works offline.
 * Templates are per-user server rows (cached locally for offline APPLY); applying one
 * MERGES into the list — what is already packed stays ticked.
 */
export function ChecklistView({ trip }: { trip: Trip }) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const templates = useTemplates((s) => s.templates);
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplMsg, setTplMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void loadTemplates();
  }, []);

  const checklist = trip.checklist;
  const groups = useMemo(() => {
    const map = new Map<string, ChecklistItem[]>();
    for (const item of checklist) {
      const g = item.group?.trim() || NO_GROUP;
      const list = map.get(g) ?? [];
      list.push(item);
      map.set(g, list);
    }
    return [...map.entries()];
  }, [checklist]);
  const groupNames = groups.map(([g]) => g).filter((g) => g !== NO_GROUP);

  const checked = checklist.filter((c) => c.checked).length;
  const templateItems = checklistToTemplateItems(trip);

  const full = roomFor.checklist(trip) === 0;

  const add = () => {
    const t = text.trim();
    if (!t || full) return;
    updateTrip(trip.id, (tr) => addChecklistItem(tr, t, group.trim() || undefined));
    setText('');
  };

  const onSaveTemplate = async () => {
    const name = tplName.trim();
    if (!name || templateItems.length === 0 || templateItems.length > MAX_TEMPLATE_ITEMS) return;
    setBusy(true);
    try {
      await saveTemplate({ id: crypto.randomUUID(), name, items: templateItems });
      setTplName('');
      setTplMsg({ ok: true, text: `Đã lưu mẫu “${name}”.` });
    } catch (err) {
      setTplMsg({ ok: false, text: templateError(err) });
    } finally {
      setBusy(false);
    }
  };

  const onDeleteTemplate = async (id: string) => {
    try {
      await removeTemplate(id);
    } catch (err) {
      setTplMsg({ ok: false, text: templateError(err) });
    }
  };

  const onApply = (items: { text: string; group?: string }[], name: string) => {
    let added = 0;
    let missing = 0;
    updateTrip(trip.id, (t) => {
      missing = missingTemplateItems(t, items);
      const next = applyChecklistTemplate(t, items);
      added = next.checklist.length - t.checklist.length;
      return next;
    });
    if (added < missing)
      setTplMsg({
        ok: false,
        text: `Chỉ thêm được ${added}/${missing} món — danh sách đã chạm giới hạn ${LIMITS.checklist} món.`,
      });
    else
      setTplMsg({
        ok: true,
        text:
          added > 0
            ? `Đã thêm ${added} món từ mẫu “${name}”.`
            : 'Danh sách đã có đủ món trong mẫu.',
      });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {checked}/{checklist.length} đã chuẩn bị
        </p>
        <button
          onClick={() => {
            setTplOpen((v) => !v);
            setTplMsg(null);
          }}
          aria-expanded={tplOpen}
          className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-600 active:bg-slate-100"
        >
          <Save size={13} />
          Mẫu
        </button>
      </div>

      {checklist.length > 0 && (
        <div
          className="h-2 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-label="Tiến độ chuẩn bị hành lý"
          aria-valuemin={0}
          aria-valuemax={checklist.length}
          aria-valuenow={checked}
        >
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{ width: `${Math.round((checked / checklist.length) * 100)}%` }}
          />
        </div>
      )}

      {tplOpen && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex gap-2">
            <input
              className={inputCls}
              aria-label="Tên mẫu"
              placeholder="Lưu danh sách này thành mẫu (vd Đi biển)"
              value={tplName}
              maxLength={200}
              onChange={(e) => setTplName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void onSaveTemplate()}
            />
            <button
              onClick={() => void onSaveTemplate()}
              disabled={
                busy ||
                !tplName.trim() ||
                templateItems.length === 0 ||
                templateItems.length > MAX_TEMPLATE_ITEMS
              }
              className="shrink-0 rounded-xl bg-brand-600 px-3 text-sm font-semibold text-white disabled:opacity-40"
            >
              Lưu mẫu
            </button>
          </div>
          {templateItems.length > MAX_TEMPLATE_ITEMS && (
            <p className="text-xs text-amber-700">
              Mẫu tối đa {MAX_TEMPLATE_ITEMS} món — danh sách hiện có {templateItems.length}.
            </p>
          )}
          {templates.length > 0 ? (
            <div>
              <p className="mb-1 text-xs text-slate-500">Bấm tên mẫu để thêm các món còn thiếu:</p>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((tpl) => (
                  <span
                    key={tpl.id}
                    className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs shadow-sm"
                  >
                    <button
                      className="min-h-7 font-medium text-brand-700"
                      onClick={() => onApply(tpl.items, tpl.name)}
                    >
                      {tpl.name} <span className="text-slate-400">({tpl.items.length})</span>
                    </button>
                    <button
                      aria-label={`Xóa mẫu ${tpl.name}`}
                      className="rounded p-1 text-slate-400 hover:text-red-500"
                      onClick={() => void onDeleteTemplate(tpl.id)}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Chưa có mẫu nào.</p>
          )}
          {tplMsg && (
            <p
              role="status"
              className={`text-xs ${tplMsg.ok ? 'text-emerald-700' : 'font-medium text-red-600'}`}
            >
              {tplMsg.text}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <input
          className={`${inputCls} flex-[2]`}
          aria-label="Món cần mang"
          placeholder="Thêm đồ cần mang…"
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <input
          className={`${inputCls} flex-1`}
          aria-label="Nhóm"
          placeholder="Nhóm"
          list="checklist-groups"
          value={group}
          maxLength={200}
          onChange={(e) => setGroup(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <datalist id="checklist-groups">
          {groupNames.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        <button
          onClick={add}
          disabled={!text.trim() || full}
          aria-label="Thêm món"
          className="shrink-0 rounded-xl bg-brand-600 px-3.5 text-white disabled:opacity-40"
        >
          <Plus size={18} />
        </button>
      </div>

      {full && (
        <p role="alert" className="text-xs font-medium text-amber-700">
          Đã đủ {LIMITS.checklist} món — xóa bớt món cũ để thêm mới.
        </p>
      )}

      {checklist.length === 0 && (
        <p className="rounded-xl border-2 border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
          Chưa có món nào — thêm từng món, hoặc mở “Mẫu” để dùng lại danh sách của chuyến trước.
        </p>
      )}

      {groups.map(([g, items]) => (
        <div key={g}>
          <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">
            {g}{' '}
            <span className="font-normal normal-case">
              ({items.filter((i) => i.checked).length}/{items.length})
            </span>
          </p>
          <div className="space-y-1">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                <button
                  onClick={() =>
                    updateTrip(trip.id, (t) =>
                      updateChecklistItem(t, item.id, { checked: !item.checked }),
                    )
                  }
                  aria-pressed={item.checked}
                  aria-label={item.checked ? `Bỏ tick ${item.text}` : `Tick ${item.text}`}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    item.checked
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {item.checked && <Check size={15} />}
                </button>
                <span
                  className={`flex-1 text-sm break-words ${item.checked ? 'text-slate-400 line-through' : ''}`}
                >
                  {item.text}
                </span>
                <button
                  onClick={() => updateTrip(trip.id, (t) => deleteChecklistItem(t, item.id))}
                  aria-label={`Xóa ${item.text}`}
                  className="rounded-lg p-1.5 text-slate-300 hover:text-red-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
