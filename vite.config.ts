import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Lên Kế Hoạch Đi',
        short_name: 'Kế Hoạch Đi',
        description:
          'Lập lịch trình, theo dõi hành trình và chi tiêu chuyến đi — hoạt động offline.',
        lang: 'vi',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f8fafc',
        theme_color: '#2563eb',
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
        // App shell is precached automatically. Tiles: cache what the traveller actually
        // looked at, hard-capped so the cache can't balloon without bound (review spec).
        runtimeCaching: [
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
});
