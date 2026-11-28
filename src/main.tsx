import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// After a deploy the old tab's lazy chunks are gone from the server; instead of a dead
// "Failed to fetch dynamically imported module" screen, reload onto the new version
// (review phase-3 2.1). The service worker has the new shell precached so this is instant.
window.addEventListener('vite:preloadError', () => window.location.reload());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
