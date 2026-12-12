import { linkClick } from '../lib/router';
import { Z } from '../lib/z';
import { BrandMark } from './BrandMark';
import { btnPrimary } from './ui';

/**
 * 404 / missing-trip page (F22). Before UI-7 it was one bare line of text + a link — no
 * brand, no header, and the way back read as body text. Now: the same slim brand header
 * as the rest of the app (skill: persistent-nav), a proper empty-state block with the
 * mark, and the way home as a real primary button (skill: empty-states — helpful message
 * AND a clear action).
 */
export function NotFound({ message }: { message: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className="sticky top-0 border-b border-slate-200 bg-white/95 backdrop-blur"
        style={{ zIndex: Z.header }}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 max-lg:[@media(max-height:480px)]:h-10">
          <BrandMark className="h-7 w-7 shrink-0 rounded-[22%]" />
          <span className="min-w-0 flex-1 truncate font-semibold text-brand-800">
            Sổ Tay Chuyến Đi
          </span>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <BrandMark className="h-20 w-20 rounded-[22%]" />
        <h1 className="text-display mt-5 font-bold">{message}</h1>
        <p className="mt-2 max-w-sm text-sm text-slate-500">
          Đường dẫn có thể đã thay đổi, hoặc nội dung đã bị xóa trên một thiết bị khác.
        </p>
        <a href="/" onClick={linkClick('/')} className={`${btnPrimary} mt-6`}>
          Về danh sách kế hoạch
        </a>
      </main>
    </div>
  );
}
