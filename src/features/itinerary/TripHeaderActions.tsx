import { ArrowDownUp, Download, FileUp, LoaderCircle } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useMenuKeyboard } from '../../lib/useMenuKeyboard';
import { Z } from '../../lib/z';

/**
 * Import and export of a trip's itinerary in the trip header (issue #94, mockup
 * itinerary-export-icon §3b–§5). From lg up: two labelled buttons. Under lg: one menu
 * button, so the header keeps its width on a 360 px phone.
 */
export function TripHeaderActions({
  exporting,
  onImport,
  onExport,
}: {
  exporting: boolean;
  onImport: () => void;
  onExport: () => void;
}) {
  return (
    <>
      <div className="hidden items-center gap-2 lg:flex">
        <button
          type="button"
          onClick={onImport}
          title="Nhập lịch trình vào kế hoạch này (Google Sheet, Excel, Word, văn bản)"
          aria-label="Nhập lịch trình"
          className={BUTTON}
        >
          <FileUp size={16} aria-hidden="true" />
          Nhập
        </button>
        <ExportButton exporting={exporting} onExport={onExport} />
      </div>
      <ActionsMenu
        className="lg:hidden"
        exporting={exporting}
        onImport={onImport}
        onExport={onExport}
      />
    </>
  );
}

const BUTTON =
  'inline-flex h-10 items-center gap-1.5 rounded-btn border border-slate-200 bg-white px-3 text-sm font-medium outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-700';

function ExportButton({ exporting, onExport }: { exporting: boolean; onExport: () => void }) {
  return (
    <button
      type="button"
      onClick={onExport}
      disabled={exporting}
      aria-busy={exporting || undefined}
      title="Xuất lịch trình (Excel)"
      className={`${BUTTON} disabled:opacity-60`}
    >
      {exporting ? (
        <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
      ) : (
        <Download size={16} aria-hidden="true" />
      )}
      {exporting ? 'Đang tạo…' : 'Xuất Excel'}
    </button>
  );
}

const MENU_ITEM =
  'flex min-h-12 w-full items-start gap-3 rounded-chip px-3 py-2 text-left outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-brand-700 disabled:opacity-60';

function ActionsMenu({
  className,
  exporting,
  onImport,
  onExport,
}: {
  className: string;
  exporting: boolean;
  onImport: () => void;
  onExport: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const onClose = useCallback(() => setOpen(false), []);
  useMenuKeyboard({ open, onClose, rootRef, triggerRef });

  // The chosen item disappears with the menu: focus goes back to the trigger, which also
  // shows the export's busy state (PR #96 review).
  const pick = (action: () => void) => {
    setOpen(false);
    triggerRef.current?.focus();
    action();
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Nhập / Xuất lịch trình"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={exporting || undefined}
        className="flex h-10 w-10 items-center justify-center rounded-chip text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-brand-700"
      >
        {/* The menu closes on "Xuất Excel": the trigger shows the export is running (PR #96). */}
        {exporting ? (
          <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
        ) : (
          <ArrowDownUp size={18} aria-hidden="true" />
        )}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Nhập / Xuất lịch trình"
          style={{ zIndex: Z.accountMenu }}
          className="absolute right-0 top-full mt-1 w-64 rounded-card border border-slate-200 bg-white p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => pick(onImport)}
            className={MENU_ITEM}
          >
            <FileUp size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-500" />
            <span>
              <span className="block font-medium">Nhập lịch trình</span>
              <span className="block text-xs text-slate-500">
                Google Sheet, Excel, Word, văn bản
              </span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={exporting}
            aria-busy={exporting || undefined}
            onClick={() => pick(onExport)}
            className={MENU_ITEM}
          >
            {exporting ? (
              <LoaderCircle
                size={18}
                aria-hidden="true"
                className="mt-0.5 shrink-0 animate-spin text-slate-500"
              />
            ) : (
              <Download size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-500" />
            )}
            <span>
              <span className="block font-medium">{exporting ? 'Đang tạo…' : 'Xuất Excel'}</span>
              <span className="block text-xs text-slate-500">Cả chuyến · mỗi ngày một màu</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
