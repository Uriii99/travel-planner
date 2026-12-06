import { Check, NotebookPen, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { INPUT_CLS } from '../../components/ui';
import { normName, useDuplicateConfirm } from '../../components/useDuplicateConfirm';
import { Z } from '../../lib/z';
import { raiseToasts, showToast } from '../../store/toast';
import {
  addChecklistItem,
  applyChecklistTemplate,
  checklistToTemplateItems,
  deleteChecklistItem,
  missingTemplateItems,
  removeChecklistItems,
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
  // Inline note editor: the id of the item whose note input is open (one at a time),
  // plus its draft — controlled here so opening another row's editor blurs (and saves)
  // the previous one.
  const [noteEditing, setNoteEditing] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  // Set once the open editor has been settled (saved, or cancelled with Escape). The
  // input's blur can still fire while React removes it, running the OLD saveNote closure
  // — with the discarded draft after Escape, or a second identical save after Enter. The
  // ref tells that late blur to do nothing (review PR #55); state cannot reach the closure.
  const noteClosed = useRef(false);
  const textRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadTemplates();
  }, []);
  // Our add bar is docked at the bottom: toasts sit above it on desktop (B8).
  useEffect(raiseToasts, []);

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

  const { guard, dialog: dupDialog } = useDuplicateConfirm();
  const add = () => {
    const t = text.trim();
    if (!t || full) return;
    guard(
      // Same item in ANOTHER group is not a twin ("Kem chống nắng" for Bố and for Con) —
      // group + text is the identity (review UI-6 round 7). The group compares the way the
      // list GROUPS (trimmed, case-sensitive), so "quần áo" ≠ "Quần áo" here as on screen
      // (round 8).
      trip.checklist.some(
        (i) => normName(i.text) === normName(t) && (i.group ?? '').trim() === group.trim(),
      ),
      t,
      () => {
        let added = false;
        updateTrip(trip.id, (tr) => {
          const next = addChecklistItem(tr, t, group.trim() || undefined);
          added = next !== tr;
          return next;
        });
        // The list filled up (sync pull) while the confirm was open: keep the text and say
        // why, instead of emptying the field with nothing added (review UI-6 round 8).
        if (!added) {
          showToast('Đã đủ số món tối đa — xóa bớt món cũ để thêm mới');
          return;
        }
        setText('');
        // Keep typing: back to the item field (also after tapping +), group is kept.
        // Deferred: after a confirm, the page is still inert behind its modal <dialog>
        // until it unmounts — a focus call now would be dropped (review UI-6 round 7).
        setTimeout(() => textRef.current?.focus(), 0);
      },
      // Hủy = "I don't want this after all": drop the stale text, keep typing position.
      () => {
        setText('');
        setTimeout(() => textRef.current?.focus(), 0);
      },
    );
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
    let addedIds: string[] = [];
    let missing = 0;
    let distinct = 0;
    updateTrip(trip.id, (t) => {
      missing = missingTemplateItems(t, items);
      distinct = missingTemplateItems({ ...t, checklist: [] }, items);
      const next = applyChecklistTemplate(t, items);
      addedIds = next.checklist.slice(t.checklist.length).map((c) => c.id);
      return next;
    });
    const added = addedIds.length;
    const already = distinct - missing;
    if (added < missing) {
      setTplMsg({
        ok: false,
        text: `Chỉ thêm được ${added}/${missing} món — danh sách đã chạm giới hạn ${LIMITS.checklist} món.`,
      });
      return;
    }
    // Spec §5.5: say exactly what merging did — "Thêm N món, M món đã có".
    const text = `Thêm ${added} món, ${already} món đã có (mẫu “${name}”).`;
    setTplMsg({ ok: true, text });
    if (added > 0)
      showToast(`Thêm ${added} món, ${already} món đã có`, () => {
        const ids = new Set(addedIds);
        updateTrip(trip.id, (t) => removeChecklistItems(t, ids));
        setTplMsg(null);
      });
  };

  /** Persist the open note editor, then close it. Empty input removes the note. */
  const saveNote = (item: ChecklistItem) => {
    if (noteClosed.current) {
      noteClosed.current = false;
      setNoteEditing(null);
      return;
    }
    const note = noteDraft.trim();
    if (note !== (item.note ?? '')) {
      updateTrip(trip.id, (t) => updateChecklistItem(t, item.id, { note: note || undefined }));
    }
    noteClosed.current = true;
    setNoteEditing(null);
  };

  return (
    <div className="space-y-3 pb-24 lg:pb-0">
      {/* Progress stays in view while scrolling a long list (spec §5.5). Sits under the
          56 px header; on desktop also under the sticky tab bar. */}
      <div
        className="sticky top-14 max-lg:[@media(max-height:480px)]:top-10 -mx-3 space-y-2 bg-paper/95 px-3 py-2 backdrop-blur lg:top-[7.0625rem]"
        style={{ zIndex: Z.stickyBar }}
        data-testid="checklist-progress"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-600">
            <b className="text-base text-slate-800 tabular-nums">
              {checked}/{checklist.length}
            </b>{' '}
            đã chuẩn bị
          </p>
          <button
            type="button"
            onClick={() => {
              setTplOpen((v) => !v);
              setTplMsg(null);
            }}
            aria-expanded={tplOpen}
            className="flex min-h-11 items-center gap-1 rounded-btn border border-field bg-white px-3 text-xs font-medium text-slate-600 active:bg-slate-100"
          >
            <Save size={14} />
            Mẫu
          </button>
        </div>

        {checklist.length > 0 && (
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-label="Tiến độ chuẩn bị"
            aria-valuemin={0}
            aria-valuemax={checklist.length}
            aria-valuenow={checked}
          >
            <div
              className="h-full rounded-full bg-sage-500 transition-all"
              style={{ width: `${Math.round((checked / checklist.length) * 100)}%` }}
            />
          </div>
        )}
      </div>

      {tplOpen && (
        <div className="space-y-2 rounded-card border border-slate-200 bg-slate-50 p-3">
          <div className="flex gap-2">
            <input
              className={INPUT_CLS}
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
              className="shrink-0 rounded-btn bg-brand-400 px-3 text-sm font-semibold text-brand-900 disabled:opacity-40"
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
                    className="flex items-center gap-1 rounded-chip bg-white px-2 py-1 text-xs shadow-sm"
                  >
                    <button
                      className="min-h-7 font-medium text-brand-700"
                      onClick={() => onApply(tpl.items, tpl.name)}
                    >
                      {tpl.name} <span className="text-slate-500">({tpl.items.length})</span>
                    </button>
                    <button
                      aria-label={`Xóa mẫu ${tpl.name}`}
                      className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-chip p-1 text-slate-500 hover:text-red-500"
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

      {checklist.length === 0 && (
        <p className="rounded-card border-2 border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
          Chưa có món nào — thêm từng món, hoặc mở “Mẫu” để dùng lại danh sách của kế hoạch trước.
        </p>
      )}

      {groups.map(([g, items]) => (
        <div key={g}>
          <p className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {g}{' '}
            <span className="font-normal normal-case">
              ({items.filter((i) => i.checked).length}/{items.length})
            </span>
          </p>
          <div className="space-y-1">
            {/* Packed items sink to the bottom of their group, dimmed (stable order). */}
            {[...items]
              .sort((a, b) => Number(a.checked) - Number(b.checked))
              .map((item) => (
                <div
                  key={item.id}
                  data-reveal-id={item.id}
                  data-checked={item.checked || undefined}
                  // Packed rows read as done via the tick + strike-through, not by fading the whole row:
                  // opacity-60 on slate-500 text was ~2.5:1 (GĐ 8 UI-1, F2).
                  className={`rounded-btn border ${item.checked ? 'border-slate-200 bg-slate-50' : 'border-slate-200 bg-white'}`}
                >
                  <div className="flex items-center gap-2 px-3 py-1.5">
                    <button
                      onClick={() =>
                        updateTrip(trip.id, (t) =>
                          updateChecklistItem(t, item.id, { checked: !item.checked }),
                        )
                      }
                      type="button"
                      aria-pressed={item.checked}
                      aria-label={item.checked ? `Bỏ tick ${item.text}` : `Tick ${item.text}`}
                      // 44 px touch target around a 28 px box (spec §1.2 rule 1).
                      className="-my-1 -ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-chip outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-chip border ${
                          item.checked
                            ? 'border-sage-500 bg-sage-500 text-white'
                            : 'border-field bg-white'
                        }`}
                      >
                        {item.checked && <Check size={15} />}
                      </span>
                    </button>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-sm break-words ${item.checked ? 'text-slate-600 line-through decoration-slate-400' : ''}`}
                      >
                        {item.text}
                      </span>
                      {/* The note rides small under the item (owner decision). Not struck
                        through when packed: it is metadata one still needs to read. */}
                      {item.note && noteEditing !== item.id && (
                        <span className="block text-xs break-words text-slate-500">
                          {item.note}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (noteEditing === item.id) {
                          saveNote(item);
                        } else {
                          noteClosed.current = false;
                          setNoteDraft(item.note ?? '');
                          setNoteEditing(item.id);
                        }
                      }}
                      // While editing, keep focus in the input on press: otherwise its blur
                      // saves + closes first and this click reopens the editor — the button
                      // could never close it with a mouse or a tap (review PR #55).
                      onMouseDown={(e) => {
                        if (noteEditing === item.id) e.preventDefault();
                      }}
                      aria-expanded={noteEditing === item.id}
                      aria-label={
                        item.note ? `Sửa ghi chú ${item.text}` : `Ghi chú cho ${item.text}`
                      }
                      className={`-my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-chip hover:text-brand-700 ${
                        item.note ? 'text-brand-600' : 'text-slate-400'
                      }`}
                    >
                      <NotebookPen size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTrip(trip.id, (t) => deleteChecklistItem(t, item.id))}
                      aria-label={`Xóa ${item.text}`}
                      className="-my-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-slate-500 hover:text-red-500"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  {noteEditing === item.id && (
                    <div className="pr-3 pb-2 pl-12">
                      <input
                        className={`${INPUT_CLS} min-h-9 text-sm`}
                        aria-label={`Nội dung ghi chú cho ${item.text}`}
                        placeholder="Ghi chú — ví dụ: loại gấp gọn, mua size 50+…"
                        value={noteDraft}
                        maxLength={500}
                        autoFocus
                        enterKeyHint="done"
                        onChange={(e) => setNoteDraft(e.target.value)}
                        onBlur={() => saveNote(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveNote(item);
                          } else if (e.key === 'Escape') {
                            // Hủy chỉnh đang gõ — đóng không lưu (blur sau đó vẫn lưu,
                            // nên phải trả draft về giá trị cũ trước khi đóng).
                            noteClosed.current = true;
                            setNoteDraft(item.note ?? '');
                            setNoteEditing(null);
                          }
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      ))}

      {/* Add bar docked at the bottom (spec §5.5): on phones fixed just above the bottom
          tab bar (the FAB is lifted above it on this tab); on desktop sticky at the end of
          the list. Enter adds and keeps typing in the item field. */}
      <div
        className="fixed inset-x-0 bottom-[calc(3.8125rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:bottom-[calc(2.8125rem+env(safe-area-inset-bottom))] border-t border-slate-200 bg-white px-3 py-2 lg:sticky lg:inset-x-auto lg:bottom-0 lg:rounded-card lg:border lg:px-2"
        style={{ zIndex: Z.dockedBar }}
        data-testid="checklist-add-bar"
      >
        <div className="mx-auto max-w-2xl">
          {full && (
            <p role="alert" className="mb-1 text-xs font-medium text-amber-700">
              Đã đủ {LIMITS.checklist} món — xóa bớt món cũ để thêm mới.
            </p>
          )}
          <div className="flex gap-2">
            <input
              ref={textRef}
              className={`${INPUT_CLS} min-h-11 flex-[2] text-base sm:text-sm`}
              aria-label="Món cần mang"
              placeholder="Thêm đồ cần mang…"
              enterKeyHint="enter"
              value={text}
              maxLength={500}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <input
              className={`${INPUT_CLS} min-h-11 flex-1 text-base sm:text-sm`}
              aria-label="Nhóm"
              placeholder="Nhóm"
              list="checklist-groups"
              value={group}
              maxLength={200}
              onChange={(e) => setGroup(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <datalist id="checklist-groups">
              {groupNames.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            <button
              type="button"
              onClick={add}
              disabled={!text.trim() || full}
              aria-label="Thêm món"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-btn bg-brand-400 text-brand-900 disabled:opacity-40"
            >
              <Plus size={18} />
            </button>
          </div>
        </div>
      </div>
      {dupDialog}
    </div>
  );
}
