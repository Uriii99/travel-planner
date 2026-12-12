import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { UpdatePrompt } from './components/UpdatePrompt';
import { recoverFromChunkError } from './lib/chunkReload';
import { captureErrors } from './lib/feedback';
import { showToast } from './store/toast';
import './index.css';

// A lazy chunk (TripMap, PickMap, the import dialog, store helpers…) or its preload could
// not be fetched — after a deploy the old hashed files are gone from the server. Every
// dynamic import() goes through Vite's preload helper, which fires this event, so one
// listener covers them all. Recover by reloading ONCE (issue #23, lib/chunkReload.ts);
// offline nothing newer can be fetched and the failing feature explains itself (e.g.
// LazyImportDialog's "Cần có mạng…"). The error still propagates: AppErrorBoundary shows
// "Đang tải lại…" or, if the one reload did not help, what to do.
window.addEventListener('vite:preloadError', () => {
  void recoverFromChunkError().then((result) => {
    if (result === 'gave-up') showToast('Tải không được — thử đóng và mở lại app.');
  });
});

// Issue #99: the last few errors can go with a "Báo lỗi" report.
captureErrors();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
    {/* Outside App: also shown on the login / loading / error screens. */}
    <UpdatePrompt />
  </StrictMode>,
);
