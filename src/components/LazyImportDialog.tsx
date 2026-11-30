import { lazy } from 'react';
import type { Trip } from '../types/trip';
import { Dialog } from './Dialog';
import { btnSecondary } from './ui';

type Props = { trip?: Trip; onClose: () => void; defaultDate?: string };

/**
 * Shown when the import code cannot be loaded. It is kept out of the precache (it is
 * rarely used), so this is almost always the FIRST use while offline (review PR #13).
 * Lives outside src/features/import on purpose: chunks holding import modules get the
 * "import-" prefix and are not precached — this fallback must stay in the app shell.
 */
function ImportUnavailable({ onClose }: Props) {
  return (
    <Dialog open onClose={onClose} title="Nhập lịch trình" size="sm:max-w-sm">
      <p className="text-sm text-slate-600">
        {navigator.onLine
          ? 'Không tải được chức năng nhập — thử lại sau ít phút.'
          : 'Cần có mạng cho lần dùng đầu tiên. Sau đó chức năng nhập dùng được cả khi offline.'}
      </p>
      <div className="mt-5 flex justify-end">
        <button type="button" className={btnSecondary} onClick={onClose}>
          Đóng
        </button>
      </div>
    </Dialog>
  );
}

const ImportDialog = lazy(() =>
  import('../features/import/ImportDialog').catch(() => ({ default: ImportUnavailable })),
);
export default ImportDialog;
