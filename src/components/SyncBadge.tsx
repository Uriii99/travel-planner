import { CloudOff, LoaderCircle, TriangleAlert, Check } from 'lucide-react';
import { resolveConflictMine, resolveConflictTheirs, useSync } from '../store/sync';
import { INDICATOR_TEXT, type SyncIndicator } from '../store/syncLogic';
import { useTrips } from '../store/trips';

const STYLE: Record<SyncIndicator, string> = {
  saved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  saving: 'bg-blue-50 text-blue-700 border-blue-200',
  syncing: 'bg-blue-50 text-blue-700 border-blue-200',
  offline: 'bg-amber-50 text-amber-700 border-amber-200',
  conflict: 'bg-red-50 text-red-700 border-red-200',
  error: 'bg-red-50 text-red-700 border-red-200',
};

function Icon({ kind }: { kind: SyncIndicator }) {
  if (kind === 'saving' || kind === 'syncing')
    return <LoaderCircle size={13} className="animate-spin" />;
  if (kind === 'offline') return <CloudOff size={13} />;
  if (kind === 'conflict' || kind === 'error') return <TriangleAlert size={13} />;
  return <Check size={13} />;
}

/** Bottom-corner sync status plus the conflict resolution banner. */
export function SyncBadge() {
  const indicator = useSync((s) => s.indicator);
  const conflicts = useSync((s) => s.conflicts);
  const trips = useTrips((s) => s.trips);
  const conflictEntries = Object.entries(conflicts);
  const invalidEntries = Object.entries(useSync((s) => s.invalidTrips));

  return (
    <>
      {invalidEntries.length > 0 && (
        <div
          role="alert"
          className="fixed inset-x-3 bottom-16 z-[45] mx-auto max-w-md rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-lg"
        >
          <p className="font-semibold">Dữ liệu chuyến đi không hợp lệ</p>
          <p className="mt-0.5">
            Máy chủ từ chối dữ liệu của {invalidEntries.length} chuyến đi (thường do khoản chi hoặc
            ghi chú quá giới hạn). Hãy mở chuyến đi và sửa/xóa mục lỗi — thay đổi mới sẽ được đồng
            bộ lại tự động.
          </p>
        </div>
      )}
      {conflictEntries.length > 0 && (
        <div role="alert" className="fixed inset-x-3 bottom-16 z-40 mx-auto max-w-md space-y-2">
          {conflictEntries.map(([id, server]) => {
            const local = trips.find((t) => t.id === id);
            const deletedOnServer = server === null;
            return (
              <div key={id} className="rounded-xl border border-red-200 bg-white p-4 shadow-lg">
                <p className="text-sm font-medium text-red-700">
                  {deletedOnServer ? 'Chuyến đi đã bị xóa' : 'Xung đột phiên bản'}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {deletedOnServer
                    ? `“${local?.name ?? ''}” đã bị xóa trên thiết bị khác trong khi bạn có thay đổi chưa đồng bộ. Khôi phục sẽ tạo lại thành chuyến mới.`
                    : `“${local?.name ?? server.name}” được sửa ở thiết bị khác. Chọn bản giữ lại — bản kia sẽ bị thay thế.`}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => resolveConflictMine(id)}
                    className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white"
                  >
                    {deletedOnServer ? 'Khôi phục bản của tôi' : 'Giữ bản của tôi'}
                  </button>
                  <button
                    onClick={() => resolveConflictTheirs(id)}
                    className="flex-1 rounded-lg border px-3 py-2 text-sm"
                  >
                    {deletedOnServer ? 'Chấp nhận xóa' : 'Dùng bản server'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="fixed bottom-3 left-3 z-40 flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium shadow-sm ${STYLE[indicator]}`}
        >
          <Icon kind={indicator} />
          {INDICATOR_TEXT[indicator]}
        </span>
      </div>
    </>
  );
}
