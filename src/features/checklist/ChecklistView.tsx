import { Check, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { inputCls } from '../../components/Dialog';
import { api } from '../../lib/api';
import {
  addChecklistItem,
  applyChecklistTemplate,
  deleteChecklistItem,
  updateChecklistItem,
} from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { ChecklistTemplate } from '../../types/templateSchema';
import type { Trip } from '../../types/trip';

/**
 * Packing checklist with grouping + reusable templates (GĐ4). Templates live server-side
 * per user (checklist_templates) so they sync across devices; applying one replaces the
 * trip's checklist as a normal trip edit — which means it inherits offline+sync for free.
 */
export function ChecklistView({ trip }: { trip: Trip }) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');

  useEffect(() => {
    api
      .listTemplates()
      .then((r) => setTemplates(r.templates))
      .catch(() => {}); // offline: templates just don't load, items still work
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, typeof trip.checklist>();
    for (const item of trip.checklist) {
      const g = item.group || 'Khác';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(item);
    }
    return [...map.entries()];
  }, [trip.checklist]);

  const checked = trip.checklist.filter((c) => c.checked).length;

  const add = () => {
    if (!text.trim()) return;
    updateTrip(trip.id, (t) => addChecklistItem(t, text.trim(), group.trim() || undefined));
    setText('');
  };

  const saveTemplate = async () => {
    if (!tplName.trim() || trip.checklist.length === 0) return;
    const tpl = {
      id: crypto.randomUUID(),
      name: tplName.trim(),
      items: trip.checklist.map((c) => ({ text: c.text, group: c.group })),
    };
    try {
      await api.putTemplate(tpl);
      setTemplates((prev) => [tpl, ...prev.filter((p) => p.id !== tpl.id)]);
      setTplName('');
    } catch {
      /* offline — user can retry when back online */
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {checked}/{trip.checklist.length} đã chuẩn bị
        </p>
        <button
          onClick={() => setTplOpen((v) => !v)}
          className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-600 active:bg-slate-100"
        >
          <Save size={13} />
          Mẫu
        </button>
      </div>

      {trip.checklist.length > 0 && (
        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{ width: `${Math.round((checked / trip.checklist.length) * 100)}%` }}
          />
        </div>
      )}

      {tplOpen && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="Tên mẫu (vd Đi biển)"
              value={tplName}
              maxLength={200}
              onChange={(e) => setTplName(e.target.value)}
            />
            <button
              onClick={() => void saveTemplate()}
              disabled={!tplName.trim() || trip.checklist.length === 0}
              className="shrink-0 rounded-xl bg-blue-600 px-3 text-sm font-semibold text-white disabled:opacity-40"
            >
              Lưu mẫu
            </button>
          </div>
          {templates.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => (
                <span
                  key={tpl.id}
                  className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs shadow-sm"
                >
                  <button
                    className="font-medium text-blue-700"
                    onClick={() => updateTrip(trip.id, (t) => applyChecklistTemplate(t, tpl.items))}
                  >
                    {tpl.name}
                  </button>
                  <button
                    aria-label={`Xóa mẫu ${tpl.name}`}
                    onClick={() => {
                      void api.deleteTemplate(tpl.id).catch(() => {});
                      setTemplates((prev) => prev.filter((p) => p.id !== tpl.id));
                    }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <input
          className={`${inputCls} flex-[2]`}
          placeholder="Thêm đồ cần mang…"
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <input
          className={`${inputCls} flex-1`}
          placeholder="Nhóm"
          value={group}
          maxLength={200}
          onChange={(e) => setGroup(e.target.value)}
        />
        <button
          onClick={add}
          disabled={!text.trim()}
          aria-label="Thêm"
          className="shrink-0 rounded-xl bg-blue-600 px-3.5 text-white disabled:opacity-40"
        >
          <Plus size={18} />
        </button>
      </div>

      {groups.map(([g, items]) => (
        <div key={g}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{g}</p>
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
                  aria-label={item.checked ? 'Bỏ tick' : 'Tick đã chuẩn bị'}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                    item.checked
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {item.checked && <Check size={15} />}
                </button>
                <span
                  className={`flex-1 text-sm ${item.checked ? 'text-slate-400 line-through' : ''}`}
                >
                  {item.text}
                </span>
                <button
                  onClick={() => updateTrip(trip.id, (t) => deleteChecklistItem(t, item.id))}
                  aria-label="Xóa"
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
