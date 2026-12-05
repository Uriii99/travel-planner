import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';

const KEY_VISITS = 'travel-planner:visits';
const KEY_DISMISSED = 'travel-planner:install-hint-dismissed';

type InstallPromptEvent = Event & { prompt: () => Promise<void> };

// Capture the event at module scope, before React mounts: it fires only once per page
// load, and from the 2nd visit on (exactly when the hint starts showing) the service
// worker already controls the page, so browsers fire it very early — a listener added
// in useEffect can miss it forever, and with it the Android/desktop install button.
let capturedPrompt: InstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep it for our own button instead of the mini-infobar
    capturedPrompt = e as InstallPromptEvent;
    for (const fn of promptListeners) fn();
  });
}

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

function readNumber(key: string): number {
  try {
    return Number(localStorage.getItem(key) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/**
 * "Thêm vào màn hình chính" (spec §3.2): installed = opens fast and works offline for sure.
 * Shown from the 2nd visit on, never when already installed, closable for good.
 * Android/desktop Chrome: real install button (beforeinstallprompt). iOS: the Share →
 * "Thêm vào MH chính" steps (Safari has no install API).
 */
export function InstallHint() {
  const [visits] = useState(() => {
    const n = readNumber(KEY_VISITS) + 1;
    try {
      localStorage.setItem(KEY_VISITS, String(n));
    } catch {
      // private mode: the hint just won't count visits
    }
    return n;
  });
  const [dismissed, setDismissed] = useState(() => readNumber(KEY_DISMISSED) === 1);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(() => capturedPrompt);

  useEffect(() => {
    const onCapture = () => setPrompt(capturedPrompt);
    promptListeners.add(onCapture);
    return () => {
      promptListeners.delete(onCapture);
    };
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(KEY_DISMISSED, '1');
    } catch {
      // ignore
    }
  };

  if (dismissed || visits < 2 || isStandalone() || (!prompt && !isIos())) return null;

  return (
    <div className="mb-5 flex items-start gap-3 rounded-card border border-brand-200 bg-brand-50 p-3 text-sm text-brand-900">
      <Download size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Thêm Sổ Tay vào màn hình chính</p>
        <p className="mt-0.5 text-brand-800">
          {prompt
            ? 'Mở nhanh như ứng dụng và dùng được cả khi mất mạng.'
            : 'Trong Safari: bấm Chia sẻ → “Thêm vào MH chính”. Mở nhanh và dùng được khi mất mạng.'}
        </p>
        {prompt && (
          <button
            type="button"
            onClick={() => {
              // The event is single-use — clear the module capture too, or a remount
              // would resurrect a dead prompt button.
              void prompt.prompt().finally(() => {
                capturedPrompt = null;
                setPrompt(null);
              });
            }}
            className="mt-2 rounded-btn bg-brand-400 px-3 py-1.5 font-medium text-brand-900 hover:bg-brand-500"
          >
            Cài đặt
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Không nhắc nữa"
        onClick={dismiss}
        className="inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded-chip p-1 text-brand-700 hover:bg-brand-100"
      >
        <X size={16} />
      </button>
    </div>
  );
}
