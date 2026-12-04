import { Z } from '../lib/z';
import { resolveConflictMine, resolveConflictTheirs, useSync } from '../store/sync';
import { useTrips } from '../store/trips';

/**
 * Conflict / invalid-data banners. The status pill itself lives in the page headers
 * (SyncStatus). Banners sit above the bottom tab bar + safe area on phones.
 */
export function SyncBadge() {
  const conflicts = useSync((s) => s.conflicts);
  const trips = useTrips((s) => s.trips);
  const conflictEntries = Object.entries(conflicts);
  const tabConflicts = useTrips((s) => s.tabConflicts);
  const resolveTab = useTrips((s) => s.resolveTabConflict);
  const invalidEntries = Object.entries(useSync((s) => s.invalidTrips));

  return (
    <>
      {tabConflicts.length > 0 && (
        // Issue #43: the same trip edited in two tabs at once — never silently merged.
        <div
          role="alert"
          style={{ zIndex: Z.conflictBanner }}
          className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-md lg:bottom-6 space-y-2"
        >
          {tabConflicts.map((c) => {
            const name = c.mine?.name ?? c.theirs?.name ?? '';
            return (
              <div key={c.id} className="rounded-xl border border-red-200 bg-white p-4 shadow-lg">
                <p className="text-sm font-medium text-red-700">Sửa cùng lúc ở hai tab</p>
                <p className="mt-1 text-sm text-slate-600">
                  {c.mine === null
                    ? `“${name}” đã bị xóa ở tab này trong khi tab khác vừa sửa nó.`
                    : c.theirs === null
                      ? `“${name}” vừa bị xóa ở tab khác trong khi tab này đang sửa nó.`
                      : `“${name}” vừa được sửa ở tab khác cùng lúc với tab này.`}{' '}
                  Chọn bản giữ lại — bản kia sẽ bị bỏ.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => resolveTab(c.id, 'mine')}
                    className="flex-1 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white"
                  >
                    Giữ bản ở tab này
                  </button>
                  <button
                    onClick={() => resolveTab(c.id, 'theirs')}
                    className="flex-1 rounded-lg border px-3 py-2 text-sm"
                  >
                    Dùng bản tab kia
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {invalidEntries.length > 0 && (
        <div
          role="alert"
          style={{ zIndex: Z.invalidBanner }}
          className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-md lg:bottom-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-lg"
        >
          <p className="font-semibold">Dữ liệu kế hoạch không hợp lệ</p>
          <p className="mt-0.5">
            Máy chủ từ chối dữ liệu của {invalidEntries.length} kế hoạch (thường do khoản chi hoặc
            ghi chú quá giới hạn). Hãy mở kế hoạch và sửa/xóa mục lỗi — thay đổi mới sẽ được đồng bộ
            lại tự động.
          </p>
        </div>
      )}
      {conflictEntries.length > 0 && (
        <div
          role="alert"
          style={{ zIndex: Z.conflictBanner }}
          className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-md lg:bottom-6 space-y-2"
        >
          {conflictEntries.map(([id, server]) => {
            const local = trips.find((t) => t.id === id);
            const deletedOnServer = server === null;
            return (
              <div key={id} className="rounded-xl border border-red-200 bg-white p-4 shadow-lg">
                <p className="text-sm font-medium text-red-700">
                  {deletedOnServer ? 'Kế hoạch đã bị xóa' : 'Xung đột phiên bản'}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {deletedOnServer
                    ? `“${local?.name ?? ''}” đã bị xóa trên thiết bị khác trong khi bạn có thay đổi chưa đồng bộ. Khôi phục sẽ tạo lại thành kế hoạch mới.`
                    : `“${local?.name ?? server.name}” được sửa ở thiết bị khác. Chọn bản giữ lại — bản kia sẽ bị thay thế.`}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => resolveConflictMine(id)}
                    className="flex-1 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white"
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
    </>
  );
}
