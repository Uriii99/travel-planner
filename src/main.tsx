import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { UpdatePrompt } from './components/UpdatePrompt';
import './index.css';

// After a deploy the old tab's lazy chunks are gone from the server; instead of a dead
// "Failed to fetch dynamically imported module" screen, reload onto the new version
// (review phase-3 2.1). The service worker has the new shell precached so this is instant.
// Offline the reload cannot fetch anything newer — it would only flash the page; the
// failed import is handled where it is used (e.g. LazyImportDialog, review PR #13).
window.addEventListener('vite:preloadError', () => {
  if (navigator.onLine) window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {/* Outside App: also shown on the login / loading / error screens. */}
    <UpdatePrompt />
  </StrictMode>,
);
