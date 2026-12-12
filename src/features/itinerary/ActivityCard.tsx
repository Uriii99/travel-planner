import {
  Check,
  ChevronDown,
  ExternalLink,
  GripVertical,
  Link2,
  MapPin,
  MoreVertical,
  Navigation,
  Pencil,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type Ref,
} from 'react';
import { hasHiddenMore, isClamped } from '../../lib/clamp';
import { directionsUrl, googleMapsLabel, googleMapsUrl } from '../../lib/maps';
import { formatVndShort } from '../../lib/money';
import { safeHttpUrl } from '../../lib/url';
import { LG_QUERY } from '../../lib/useMediaQuery';
import { menuPlacement, useMenuKeyboard, type MenuPlacement } from '../../lib/useMenuKeyboard';
import { Z } from '../../lib/z';
import { menuItemCls } from '../../components/ui';
import type { Activity, ActivityCategory } from '../../types/trip';
import { CATEGORIES } from './categories';
import { dayBgCls, dayOutlineCls } from './dayColors';

export function CategoryChip({ category }: { category: ActivityCategory }) {
  const c = CATEGORIES[category];
  const Icon = c.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 shrink-0 rounded-full px-1.5 py-0.5 text-caption font-medium whitespace-nowrap ${c.chip}`}
    >
      <Icon size={12} />
      {c.label}
    </span>
  );
}

/**
 * Order dot on the timeline rail. Colour carries the DAY (decision 1b — one colour per
 * day, shared with the day tabs, the table and the map markers); status is never
 * colour-only: done = ✓ instead of the number, skipped = dimmed/struck number plus the
 * "Bỏ qua" chip on the card, planned = the plain number.
 */
export function NumberBadge({
  activity,
  index,
  dayIndex,
  small,
}: {
  activity: Activity;
  index: number;
  dayIndex: number;
  small?: boolean;
}) {
  const skipped = activity.status === 'skipped';
  // Skipped = outlined disc in the day colour on white with a struck number — NOT an
  // opacity fade: a faded fill drops the white number below 4.5:1 (review UI-3). The day
  // colour on white has the same ratio as white on the day colour (tested ≥ 4.5:1).
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
        small ? 'h-6 w-6' : 'h-7 w-7'
      } ${skipped ? `border-2 bg-white ${dayOutlineCls(dayIndex)}` : `text-white ${dayBgCls(dayIndex)}`}`}
    >
      {activity.status === 'done' ? (
        <Check size={14} />
      ) : (
        <span className={skipped ? 'line-through' : ''}>{index + 1}</span>
      )}
    </span>
  );
}

/**
 * Fixed chrome over the trip page that a menu must not slide under: sticky header (+ the
 * tab bar on desktop) on top; bottom nav + the speed-dial + button on phones (it sits on
 * the right, where the menu opens). Kept with the layout numbers in TripPage / SpeedDial.
 */
function chromeInsets() {
  if (window.matchMedia?.(LG_QUERY).matches) return { top: 112, bottom: 16 };
  const landscape = window.innerHeight <= 480;
  return { top: landscape ? 48 : 64, bottom: landscape ? 104 : 140 };
}

type Props = {
  activity: Activity;
  index: number;
  /** 0-based index of the day this card belongs to — drives the dot colour (1b). */
  dayIndex: number;
  /** Timeline ends: the first card has no rail above its dot, the last none below. */
  first?: boolean;
  last?: boolean;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  /** "Xóa" in the ⋯ menu — deletes at once with an undo toast (TripPage). */
  onDelete?: () => void;
  /** "Chi phí" in the ⋯ menu: opens the expense form prefilled with this activity. */
  onLogExpense?: () => void;
  /** Sortable wiring (ref, style, listeners) supplied by the drag-and-drop wrapper. */
  containerRef?: Ref<HTMLDivElement>;
  containerProps?: HTMLAttributes<HTMLDivElement>;
  handleProps?: HTMLAttributes<HTMLButtonElement>;
  handleRef?: Ref<HTMLButtonElement>;
  dragging?: boolean;
};

/**
 * Timeline card (GĐ 8 UI-3, decision 1a + mockup A): one labelled primary action —
 * "Chỉ đường" when the activity has a place, "Sửa" otherwise — because the phone is
 * used one-handed while walking; every other action lives in the ⋯ menu behind the
 * same accessible names as before. The time column and the order dot sit OUTSIDE the
 * card on the timeline rail (the rail itself is drawn by TripPage).
 */
export function ActivityCard({
  activity: a,
  index,
  dayIndex,
  first = false,
  last = false,
  selected,
  onSelect,
  onEdit,
  onDelete,
  onLogExpense,
  containerRef,
  containerProps,
  handleProps,
  handleRef,
  dragging,
}: Props) {
  const skipped = a.status === 'skipped';
  const [expanded, setExpanded] = useState(false);
  const extra = !!(a.note || a.journal);
  // Issue #20: "Xem thêm" only when something is really hidden — the one-line preview is
  // cut (measured), or a journal exists that the preview does not show. The preview keeps
  // newlines flattened (option 1 in the issue), so a short two-line note that fits on one
  // line needs no button. Re-measured on resize / rotation.
  const previewRef = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  const preview = a.note ?? a.journal;
  useLayoutEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const measure = () => setCut(isClamped(el));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [preview, expanded]);
  const hiddenMore = hasHiddenMore(a, cut);

  // ⋯ menu — shared popover behaviour (focus inside, arrows skip disabled, Esc returns
  // focus here, click-outside closes). Additionally closes when a drag starts (the card
  // lifting mid-menu is nonsense) and when the page scrolls under it.
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  // Open upwards when the space below the trigger cannot hold the menu (last cards above
  // the bottom nav): the menu then never needs a page scroll to be seen, which would
  // otherwise trip the scroll-to-close listener below.
  const [place, setPlace] = useState<MenuPlacement>({ up: false, maxH: 'max-h-80' });
  const toggleMenu = () => {
    if (!menuOpen) setPlace(menuPlacement(menuTriggerRef.current, chromeInsets()));
    setMenuOpen((o) => !o);
  };
  const menuRootRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useMenuKeyboard({
    open: menuOpen,
    onClose: closeMenu,
    rootRef: menuRootRef,
    triggerRef: menuTriggerRef,
  });
  // Close the menu when a drag starts — render-time state adjustment (the React-endorsed
  // alternative to a setState-in-effect cascading render).
  const [wasDragging, setWasDragging] = useState(dragging);
  if (dragging !== wasDragging) {
    setWasDragging(dragging);
    if (dragging) setMenuOpen(false);
  }
  useEffect(() => {
    if (!menuOpen) return;
    // Capture phase: scroll does not bubble. A scroll INSIDE the menu itself must not
    // close it — only the page/list moving underneath does (spec UI-3).
    const onScroll = (e: Event) => {
      const t = e.target;
      // The page itself scrolls with target = document (a Node) — window is not one.
      if (!(t instanceof Node) || !menuRootRef.current?.contains(t)) closeMenu();
    };
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [menuOpen, closeMenu]);

  const link = safeHttpUrl(a.link);
  const pick = (fn: (() => void) | undefined) => {
    // Park focus on ⋯ BEFORE the item unmounts: a dialog opened by fn (Sửa, Chi phí)
    // remembers the focused element and returns focus there on close — with the item
    // already gone it would fall to <body> (review UI-3).
    menuTriggerRef.current?.focus({ preventScroll: true });
    closeMenu();
    fn?.();
  };

  return (
    <div
      ref={containerRef}
      {...containerProps}
      id={`card-${a.id}`}
      className={`flex gap-2.5 ${dragging ? 'relative z-10' : ''}`}
    >
      {/* Time column on the rail (mockup A): start bold, end quieter below. An end time
          without a start keeps its leading dash ("–10:00", as formatTimeRange) so it is
          not read as a start time. */}
      <div className="w-11 shrink-0 pt-3 text-right tabular-nums">
        {a.startTime && <div className="text-small font-bold text-slate-700">{a.startTime}</div>}
        {a.endTime && (
          <div className="text-caption text-slate-500">
            {a.startTime ? a.endTime : `–${a.endTime}`}
          </div>
        )}
      </div>
      {/* Order dot on the rail. The segment below runs through the gap to the next card
          (-mb-2.5 = the list's space-y-2.5), so consecutive cards draw one continuous line
          that starts at the first dot and stops at the last. */}
      <div className="flex w-7 shrink-0 flex-col items-center">
        <div aria-hidden="true" className={`h-3 w-0.5 ${first ? '' : 'bg-brand-200'}`} />
        <NumberBadge activity={a} index={index} dayIndex={dayIndex} />
        {!last && (
          <div aria-hidden="true" data-rail="" className="-mb-2.5 w-0.5 flex-1 bg-brand-200" />
        )}
      </div>

      <div
        onClick={onSelect}
        className={`group min-w-0 flex-1 cursor-pointer rounded-card border bg-white p-3 transition ${
          selected
            ? 'border-brand-700 ring-2 ring-brand-300'
            : 'border-slate-200 hover:border-brand-300'
        } ${dragging ? 'opacity-80 shadow-lg' : ''}`}
      >
        <div className="flex gap-1">
          {/* Drag only from this handle (44×44 touch target) — scrolling over the card
              itself never starts a drag (spec §5.2). */}
          <button
            ref={handleRef}
            type="button"
            {...handleProps}
            onClick={(e) => e.stopPropagation()}
            className="-ml-2 flex h-11 w-11 shrink-0 cursor-grab touch-none items-center justify-center self-start rounded-chip text-slate-500 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
            title="Kéo để đổi thứ tự / thả lên tab ngày để chuyển ngày"
            aria-label={`Kéo ${a.title}`}
          >
            <GripVertical size={18} aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryChip category={a.category} />
              {skipped && (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-caption text-slate-500">
                  Bỏ qua
                </span>
              )}
              {a.plannedCost ? (
                <span className="ml-auto text-sm font-medium whitespace-nowrap text-slate-700 tabular-nums">
                  {formatVndShort(a.plannedCost)}
                </span>
              ) : null}
            </div>
            <div
              className={`mt-0.5 font-medium break-words ${skipped ? 'text-slate-500 line-through' : ''}`}
            >
              {a.title}
            </div>
            {a.place && (
              <div className="flex items-center gap-1 text-sm text-slate-500">
                <MapPin size={14} className="shrink-0" />
                <span className="truncate">{a.place.name}</span>
              </div>
            )}
            {(extra || expanded) && (
              // The "Xem thêm / Thu gọn" toggle sits with the note it opens (B5).
              <div className="mt-1 flex items-start gap-2">
                {expanded ? (
                  <div className="min-w-0 flex-1 space-y-1 text-xs whitespace-pre-line text-slate-600">
                    {a.note && <p className="italic">{a.note}</p>}
                    {a.journal && (
                      <p>
                        <b>Nhật ký:</b> {a.journal}
                      </p>
                    )}
                  </div>
                ) : (
                  <div
                    ref={previewRef}
                    data-testid="note-preview"
                    className="line-clamp-1 min-w-0 flex-1 text-xs text-slate-500 italic"
                  >
                    {preview}
                  </div>
                )}
                {(hiddenMore || expanded) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpanded((v) => !v);
                    }}
                    aria-expanded={expanded}
                    className="-my-3 inline-flex min-h-11 shrink-0 items-center gap-0.5 px-1 text-xs font-medium text-brand-700"
                  >
                    {expanded ? 'Thu gọn' : 'Xem thêm'}
                    <ChevronDown
                      size={14}
                      className={expanded ? 'rotate-180' : ''}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
            )}

            {/* One labelled primary action (F9/1a) + the ⋯ menu with everything else. */}
            <div className="mt-2 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              {a.place ? (
                <a
                  href={directionsUrl(a.place)}
                  target="_blank"
                  rel="noopener"
                  aria-label="Chỉ đường"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-btn border border-brand-600 px-3 text-sm font-medium whitespace-nowrap text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-700"
                >
                  <Navigation size={15} aria-hidden="true" />
                  Chỉ đường
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onEdit}
                  aria-label="Sửa"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-btn border border-brand-600 px-3 text-sm font-medium whitespace-nowrap text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-700"
                >
                  <Pencil size={15} aria-hidden="true" />
                  Sửa
                </button>
              )}
              <div ref={menuRootRef} className="relative ml-auto">
                <button
                  ref={menuTriggerRef}
                  type="button"
                  onClick={toggleMenu}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-controls={menuOpen ? menuId : undefined}
                  aria-label={`Thao tác với “${a.title}”`}
                  data-menu-for={a.id}
                  className="flex h-9 w-9 items-center justify-center rounded-chip text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-brand-700"
                >
                  <MoreVertical size={18} aria-hidden="true" />
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    id={menuId}
                    aria-label={`Thao tác với “${a.title}”`}
                    style={{ zIndex: Z.activityMenu }}
                    className={`absolute right-0 ${place.up ? 'bottom-full mb-1' : 'top-full mt-1'} ${place.maxH} w-52 overflow-y-auto rounded-card border border-slate-200 bg-white p-1 shadow-lg`}
                  >
                    {/* When the primary action is "Sửa" the menu does not repeat it (1a). */}
                    {a.place && (
                      <button
                        type="button"
                        role="menuitem"
                        aria-label="Sửa"
                        className={`${menuItemCls('default')} items-center text-slate-700`}
                        onClick={() => pick(onEdit)}
                      >
                        <Pencil size={16} aria-hidden="true" /> Sửa
                      </button>
                    )}
                    {onLogExpense && (
                      <button
                        type="button"
                        role="menuitem"
                        aria-label="Chi phí"
                        className={`${menuItemCls('default')} items-center text-slate-700`}
                        onClick={() => pick(onLogExpense)}
                      >
                        <Wallet size={16} aria-hidden="true" /> Chi phí
                      </button>
                    )}
                    {a.place && (
                      <a
                        role="menuitem"
                        href={googleMapsUrl(a.place)}
                        target="_blank"
                        rel="noopener"
                        aria-label={googleMapsLabel(a.place)}
                        className={`${menuItemCls('default')} items-center text-slate-700`}
                        onClick={closeMenu}
                      >
                        <ExternalLink size={16} aria-hidden="true" /> {googleMapsLabel(a.place)}
                      </a>
                    )}
                    {link && (
                      <a
                        role="menuitem"
                        href={link}
                        target="_blank"
                        rel="noopener"
                        aria-label="Link"
                        className={`${menuItemCls('default')} items-center text-slate-700`}
                        onClick={closeMenu}
                      >
                        <Link2 size={16} aria-hidden="true" /> Link
                      </a>
                    )}
                    {onDelete && (
                      // The undo toast is the safety net instead of a confirm (review #38).
                      <button
                        type="button"
                        role="menuitem"
                        aria-label={`Xóa ${a.title}`}
                        className={`${menuItemCls('danger')} items-center text-red-600`}
                        onClick={() => pick(onDelete)}
                      >
                        <Trash2 size={16} aria-hidden="true" /> Xóa
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
