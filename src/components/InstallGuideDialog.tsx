import { Check, Download, MoreVertical, Plus, Share } from 'lucide-react';
import { btnPrimary } from './ui';
import { Dialog } from './Dialog';

/**
 * "Cài lên màn hình chính" steps for the account menu: how to add the app to the home
 * screen on iPhone / iPad (Safari has no install button) and on Android (Chrome). Opened on
 * demand, so it does not depend on the install-hint timing in InstallHint.
 */
export function InstallGuideDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Cài lên màn hình chính" size="sm:max-w-sm">
      <div className="space-y-4 text-sm text-slate-700">
        <section aria-labelledby="install-ios">
          <h3 id="install-ios" className="font-semibold text-slate-900">
            iPhone / iPad (Safari)
          </h3>
          <ol className="mt-2 space-y-2">
            <li className="flex items-start gap-3">
              <Share size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-700" />
              <span>Bấm nút Chia sẻ ở thanh dưới (iPhone) hoặc thanh trên (iPad).</span>
            </li>
            <li className="flex items-start gap-3">
              <Plus size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-700" />
              <span>Chọn “Thêm vào MH chính”.</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-700" />
              <span>Mở Sổ Tay từ biểu tượng vừa tạo.</span>
            </li>
          </ol>
        </section>
        <section aria-labelledby="install-android">
          <h3 id="install-android" className="font-semibold text-slate-900">
            Android (Chrome)
          </h3>
          <ol className="mt-2 space-y-2">
            <li className="flex items-start gap-3">
              <MoreVertical
                size={18}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-brand-700"
              />
              <span>Bấm menu ⋮ ở góc trên.</span>
            </li>
            <li className="flex items-start gap-3">
              <Download size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-700" />
              <span>Chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.</span>
            </li>
          </ol>
        </section>
        <p className="text-xs text-slate-500">
          Mở dạng ứng dụng giúp lưu đăng nhập ổn định hơn và dùng được khi mất mạng.
        </p>
        <div className="flex justify-end">
          <button type="button" onClick={onClose} className={btnPrimary}>
            Đã hiểu
          </button>
        </div>
      </div>
    </Dialog>
  );
}
