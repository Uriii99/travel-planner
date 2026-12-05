import { Check, CloudOff, LoaderCircle, RefreshCw, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { syncNow, useSync } from '../store/sync';
import { INDICATOR_TEXT, type SyncIndicator } from '../store/syncLogic';

const STYLE: Record<SyncIndicator, string> = {
  saved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  saving: 'bg-brand-50 text-brand-700 border-brand-200',
  syncing: 'bg-brand-50 text-brand-700 border-brand-200',
  offline: 'bg-amber-50 text-amber-800 border-amber-200',
  conflict: 'bg-red-50 text-red-700 border-red-200',
  error: 'bg-red-50 text-red-700 border-red-200',
};

/** Short labels for the header pill; the full sentence is in the panel. */
const SHORT: Record<SyncIndicator, string> = {
  saved: 'Đã lưu',
  saving: 'Đang lưu',
  syncing: 'Chờ gửi',
  offline: 'Offline',
  conflict: 'Xung đột',
  error: 'Lỗi',
};

export function SyncIcon({ kind, size = 14 }: { kind: SyncIndicator; size?: number }) {
  if (kind === 'saving' || kind === 'syncing')
    return <LoaderCircle size={size} className="animate-spin" />;
  if (kind === 'offline') return <CloudOff size={size} />;
  if (kind === 'conflict' || kind === 'error') return <TriangleAlert size={size} />;
  return <Check size={size} />;
}

const hhmm = (ms: number) =>
  new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(ms);

/**
 * Header sync pill (spec §2.1): always visible, and tappable — the panel says when the
 * last round finished, how many trips still wait to be sent, and offers "Đồng bộ ngay".
 * A traveller who edited while out of signal needs to KNOW it reached the server.
 */
export function SyncStatus() {
  const indicator = useSync((s) => s.indicator);
  const online = useSync((s) => s.online);
  const lastSyncedAt = useSync((s) => s.lastSyncedAt);
  const pending = useSync(
    (s) => Object.values(s.meta).filter((m) => m.dirty || m.pendingDelete).length,
  );
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Trạng thái đồng bộ: ${INDICATOR_TEXT[indicator]}`}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${STYLE[indicator]}`}
      >
        <SyncIcon kind={indicator} />
        <span>{SHORT[indicator]}</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Đồng bộ"
          className="absolute right-0 mt-2 w-72 rounded-card border border-slate-200 bg-white p-3 text-sm shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-1.5 font-medium text-slate-800">
              <SyncIcon kind={indicator} />
              {INDICATOR_TEXT[indicator]}
            </p>
            <button
              type="button"
              aria-label="Đóng"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-chip p-0.5 text-slate-500 hover:bg-slate-100"
            >
              <X size={14} />
            </button>
          </div>
          <dl className="mt-2 space-y-1 text-slate-600">
            <div className="flex justify-between gap-2">
              <dt>Đồng bộ xong lúc</dt>
              <dd className="tabular-nums">
                {lastSyncedAt ? hhmm(lastSyncedAt) : 'chưa có trong lần mở này'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Kế hoạch có thay đổi chờ gửi</dt>
              <dd className="tabular-nums">{pending}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">
            Mọi thay đổi luôn được lưu trên máy này trước, rồi tự gửi lên máy chủ khi có mạng.
          </p>
          <button
            type="button"
            disabled={!online}
            onClick={() => {
              syncNow();
              setOpen(false);
            }}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-btn bg-brand-400 px-3 py-2 font-medium text-brand-900 hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={14} />
            {online ? 'Đồng bộ ngay' : 'Cần mạng để đồng bộ'}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Thin "offline" strip under a header (spec §2.1). Closable; it comes back the next time
 * the connection drops.
 */
export function OfflineBar() {
  const online = useSync((s) => s.online);
  const [dismissed, setDismissed] = useState(false);
  const [seenOnline, setSeenOnline] = useState(online);
  if (seenOnline !== online) {
    setSeenOnline(online);
    if (!online) setDismissed(false);
  }
  if (online || dismissed) return null;
  return (
    <div className="flex items-center gap-2 border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900">
      <CloudOff size={14} className="shrink-0" />
      <span className="min-w-0 flex-1">
        Đang offline — mọi thay đổi vẫn được lưu trên máy này và tự gửi khi có mạng.
      </span>
      <button
        type="button"
        aria-label="Ẩn thông báo offline"
        onClick={() => setDismissed(true)}
        className="inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded-chip p-0.5 hover:bg-amber-100"
      >
        <X size={14} />
      </button>
    </div>
  );
}
