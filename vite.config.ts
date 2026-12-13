import { execSync } from 'node:child_process';
import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Dev server port — also the E2E base URL (playwright.config.ts reads it from here). */
export const DEV_PORT = 5173;

/** Short commit of the checkout being built ("" outside git): the exact build, where the
 *  tag only names the release. */
const gitCommit = (): string => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
};

export default defineConfig({
  server: { port: DEV_PORT },
  // Version shown in the UI (src/lib/version.ts): deploy.yml sets RELEASE to the tag it
  // deploys — also when called from release.yml, where GITHUB_REF_NAME would be "main".
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(process.env.RELEASE ?? ''),
    'import.meta.env.VITE_APP_BUILD': JSON.stringify(gitCommit()),
  },
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      // Issue #23: 'autoUpdate' (skipWaiting + clientsClaim) activated a new worker in the
      // middle of a session and cleanupOutdatedCaches then deleted the chunks the running
      // index.html still referenced → white screen. 'prompt': the new worker waits until
      // the user taps "Tải lại" (src/components/UpdatePrompt.tsx, useRegisterSW — which
      // also registers the worker, so no registerSW.js is injected any more).
      registerType: 'prompt',
      // Logo SVG too: the login screen and header show it offline.
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Sổ Tay Chuyến Đi',
        short_name: 'Sổ Tay',
        description: 'Lên kế hoạch, ghi lại đặt chỗ và theo dõi chi tiêu cho mỗi chuyến đi.',
        lang: 'vi',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#fdf8ef',
        theme_color: '#176b70',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // 'prompt' turns off both skipWaiting and clientsClaim. Keeping skipWaiting off is
        // the #23 fix; clientsClaim only takes pages that have NO worker yet — i.e. the
        // very first install — so the first session is controlled at once (tiles and the
        // import chunk get cached, offline works without a reload). Updates still wait
        // for "Tải lại" or for every tab to close (review PR #23).
        clientsClaim: true,
        // GĐ5: the import feature (dialog chunks + parser worker, see build/worker below)
        // is rarely used — keep it OUT of the precache so the app shell does not grow;
        // it is cached at runtime the first time it is used (CacheFirst: hashed names).
        globIgnores: ['**/assets/import-*'],
        // App shell is precached automatically. Tiles: cache what the traveller actually
        // looked at, hard-capped so the cache can't balloon without bound (review spec).
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith('/assets/import-'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'import-code',
              expiration: { maxEntries: 40, maxAgeSeconds: 90 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Style/TileJSON/fonts/sprites have NO version in their URL — a 30-day hard cache
            // would pin the app to a tileset version OpenFreeMap later deletes (review 2.3).
            // SWR: instant render offline, but revalidated whenever online.
            urlPattern:
              /^https:\/\/tiles\.openfreemap\.org\/(styles|fonts|sprites)\/.*|^https:\/\/tiles\.openfreemap\.org\/planet\/?$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'map-style',
              expiration: { maxEntries: 60, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Versioned tiles (/planet/20251001_…/z/x/y.pbf) are immutable — CacheFirst is safe.
            // statuses [200] only: opaque responses cost ~7MB of quota each in Chrome; and
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/planet\/\d{8}.*$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 400, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Shaded relief of the bright style (source ne2_shaded): static raster tiles that the
            // map-tiles rule does not cover. Without this rule the relief is missing offline.
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/natural_earth\/.*$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-relief',
              expiration: { maxEntries: 120, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Place search is useless offline anyway, and caching the URLs leaks the user's
            // search history into shared CacheStorage on shared devices (review 2.4).
            urlPattern: /^https:\/\/photon\.komoot\.io\/.*/i,
            handler: 'NetworkOnly',
          },
        ],
        // /api/* must hit the worker, never the SPA fallback — debugging /api/health in the
        // address bar should show JSON, not the app shell (review 2.5).
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Chunks that hold the import feature get an "import-" prefix: the PWA ignores
        // them for precaching (globIgnores above) and caches them on first use instead.
        chunkFileNames: (chunk) =>
          // Vite module ids use "/" on every OS.
          // facadeModuleId too: a dynamic-import facade chunk may own no modules.
          [chunk.facadeModuleId ?? '', ...chunk.moduleIds].some((id) =>
            /\/src\/(features|lib)\/import\//.test(id),
          )
            ? 'assets/import-[name]-[hash].js'
            : 'assets/[name]-[hash].js',
      },
    },
  },
  worker: {
    // Module worker (same origin → CSP worker-src 'self'); its files share the prefix.
    format: 'es',
    rolldownOptions: {
      output: {
        // ONLY the import worker gets the prefix: MapLibre's worker goes through this same
        // config and must stay precached, or the map breaks offline.
        entryFileNames: (chunk) =>
          chunk.facadeModuleId && /\/src\/lib\/import\//.test(chunk.facadeModuleId)
            ? 'assets/import-worker-[hash].js'
            : 'assets/[name]-[hash].js',
        chunkFileNames: (chunk) =>
          chunk.moduleIds.some((id) => /\/src\/lib\/import\//.test(id))
            ? 'assets/import-worker-[name]-[hash].js'
            : 'assets/[name]-[hash].js',
      },
    },
  },
});
