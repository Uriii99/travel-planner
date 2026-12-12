# Architecture

🌐 **English** · [Tiếng Việt](architecture.vi.md)

This document describes how the system is built and how a request moves through it, both on a developer's machine and on Cloudflare. For features and product scope see the [README](../README.md). For commands and the release process see [development](development.md).

## 1. Overview

The application has three parts that run in different places.

| Part | Runs in | Source | Responsibility |
| :--- | :--- | :--- | :--- |
| Client | Browser | `src/` | UI (React), state (Zustand), offline copy (IndexedDB), sync queue |
| API | Cloudflare Worker (`workerd`) | `worker/` | Authentication, validation, data access (Hono + Zod) |
| Database | Cloudflare D1 (SQLite) | `migrations/` | Primary data store |

There is no always-on server. The Worker runs only while handling a request. Static assets are served by Cloudflare from the same domain as the API, so the browser sends cookies without CORS.

`wrangler.jsonc` describes the Worker name, the entry point, the `/api/*` route, the D1 binding and the single-page-app fallback. Local development and production read the same file, so both behave the same way.

## 2. Components

```
Browser (React PWA)
├─ UI ─────────────── src/features/*, src/components/*
├─ State ──────────── src/store/* (Zustand, persisted to IndexedDB)
├─ Sync ───────────── src/store/sync.ts (queue, version checks, conflicts)
├─ Import ─────────── src/lib/import/* (parsed in a Web Worker)
└─ Map ────────────── src/features/map/* (MapLibre GL)
        │  fetch('/api/…')  same origin, cookie session
        ▼
Worker (Hono)  worker/index.ts
├─ Middleware ─────── security headers, Origin check, body size limit, session check
├─ Auth ───────────── worker/auth/* (passwords, sessions, rate limit)
├─ Routes ─────────── trips, checklist templates, geo lookups, feedback, health
        │  env.DB.prepare(…).bind(…)
        ▼
D1 (SQLite)  migrations/0001…0007
```

Shared code lives in `src/types/` (types and Zod schemas). The client and the Worker validate with the same schema, so data that the server would reject is never queued on the client.

## 3. Request paths

### 3.1 Development (`npm run dev`)

1. `vite` starts with three plugins: React, Tailwind and `@cloudflare/vite-plugin`.
2. The Cloudflare plugin runs the Worker in `workerd`, the same runtime as production, with a local D1 database under `.wrangler/state/`.
3. Requests to `/api/*` go to the Worker. Everything else goes to Vite, which serves the React app and hot-reloads changes.

Serving one port (`localhost:5173`) for both parts keeps the cookie and origin behaviour identical to production.

### 3.2 Production

1. The request reaches the Cloudflare data centre closest to the user.
2. `wrangler.jsonc` decides the path:
   - `/api/*` runs the Worker first.
   - Static files (JavaScript, CSS, icons) are returned directly from the asset store, without running the Worker.
   - Any other path returns `index.html`, and the React router renders the page.
3. The Worker reads the session cookie, queries D1 with prepared statements and returns JSON.

### 3.3 Tests

- **Worker tests** call `app.request('/api/…')` on the Hono app with a mock `DB`. No network and no database are involved. Failure paths (for example a broken database) are easy to simulate.
- **Client tests** are Vitest unit tests on pure functions (parsing, formatting, expense totals, sync logic) and React Testing Library for components.
- **End-to-end tests** run Playwright against the real dev stack (Vite, the Worker and a local D1).

### 3.4 Build and deploy

- `npm run build` runs `tsc -b` and `vite build`. Output goes to `dist/`. File names contain content hashes, so changed code always gets new file names.
- `npm run deploy` runs `check`, `npm audit` and `build` first, then `wrangler deploy`. The CI workflow `deploy.yml` does the same, and sets the `RELEASE` value to the git tag so the app shows its version.

## 4. Authentication and sessions

| Topic | Behaviour |
| :--- | :--- |
| Registration | Username, password of at least 12 characters, and an invite code compared in constant time with the `INVITE_CODE` secret. |
| Passwords | PBKDF2-SHA256 with 600,000 iterations in total, run as six chained 100,000-iteration steps because the Workers runtime limits a single derivation to 100,000 iterations. Stored in `users`. |
| Login | Usernames are case-sensitive: stored and matched exactly as typed (`WHERE username = ?`). A unique index on `lower(username)` only stops two accounts that differ in case. A missing user still runs a hash against a dummy value, to avoid revealing which usernames exist. |
| Rate limit | 20 failed attempts per 15 minutes per IP, and 5 per 15 minutes per username (case-insensitive). Counters are atomic in D1. The same limit applies to sign-in, registration and password reset. |
| Session | Cookie `__Host-session`: a base64 payload of `sid` (session row id), user id, username, `tv` (token version), expiry and `rm` (remembered or not), signed with HMAC-SHA256 using `SESSION_SECRET`. `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`. The cookie lasts 30 days (`SESSION_TTL_MS`); a session not remembered on the device gets no `Max-Age`. |
| Revocation | Each request reads the `sessions` row named by `sid` together with the user's `tv` from D1. Sign-out deletes that row, so the cookie stops working on the server too. A password reset or "sign out other devices" increments `tv` and deletes the session rows (every row on a reset, the other devices' rows otherwise), which invalidates every older session immediately. |
| Renewal | While it has less than 7 days left, the cookie is re-issued for up to another 30 days, but never beyond the session row's absolute expiry: 90 days from sign-in (`SESSION_MAX_MS`). |
| Data access | Every query filters by the `user_id` taken from the session, which prevents access to other users' records (IDOR). |

## 5. Data model and sync

### 5.1 Storage

- **D1** is the source of truth. Each user's trips are stored as one JSON document per trip in the `trips` table, with a `version` column and `user_id`. Checks in the schema include `json_valid(data)` and `version >= 1`.
- **Packing-list templates** are stored in `checklist_templates`, scoped by user, and are not part of any trip.
- **IndexedDB** holds a copy for fast loading and offline use. It is namespaced per user (`travel-planner:trips:<userId>`), so switching accounts in the same browser never mixes data.

### 5.2 Writes

1. A user action changes the trip through a pure function in `src/store/tripOps.ts`.
2. The result is saved to IndexedDB and queued for sync.
3. The sync engine sends `PUT /api/trips/:id` with the trip's `version`.
4. If the server has a newer version, the request returns `409` and the client shows the conflict. The user chooses which copy to keep.
5. A successful write increments `version`.

Offline edits stay in the queue and are sent when the connection returns. Login and logout reload the page, so each session starts from a clean state.

### 5.3 Import, export and backup

- **Import** (Excel, Sheets, Word, CSV, text, JSON) runs in the browser inside a Web Worker. Files never leave the device. The result is previewed and then saved as an ordinary trip edit. Details in §6.
- **Export** is JSON for full backup, or CSV and Excel for reading. Expense CSV files use UTF-8 with a BOM and CRLF line endings. Every cell is quoted, and a cell that starts with `=`, `+`, `-`, `@`, a tab or a CR gets an apostrophe in front, so spreadsheet programs do not run it as a formula (`csvCell` in `src/lib/expenseReport.ts`). The Excel file is written by hand (SpreadsheetML in a zip, using `fflate`), with one colour per day.
- **Restore** validates the JSON with the shared Zod schema and gives every record a new id before saving, so the original trip is not overwritten.

## 6. Import pipeline

```
Source  ──►  Reader (worker)  ──►  Column mapping  ──►  Normalise  ──►  Preview  ──►  Apply
 file/paste   format by extension     guess + user       pure functions    edit, drop,    pure function,
              text, CSV, XLSX, DOCX,  correction          (dates, times,   check        then trip save
              JSON; size limits                           money, links)    duplicates
```

- Readers are in `src/lib/import/sources/`. XLSX and DOCX are zip archives read with `fflate`, with a 50 MB limit on decompressed bytes (zip-bomb guard). XML is parsed with `saxen`. External entities are never read.
- The Worker is created on demand, and the import code is excluded from the service-worker precache. It is downloaded the first time a user opens the import dialog.
- Applying an import uses the same validation as a normal edit. An invalid row blocks the save and is reported.

## 7. Offline and PWA

- `vite-plugin-pwa` generates the service worker in `generateSW` mode and precaches the application shell.
- Updates use the `prompt` strategy. A new service worker waits until the user chooses "Tải lại". This avoids a blank page when old chunks are removed while an old `index.html` is open.
- After the reload, the first start on a newer release shows the toast "Đã cập nhật lên vX.Y.Z" once (`src/lib/updatedNote.ts`). The release seen last is kept per device in `localStorage` (`travel-planner:seen-version`). The first run on a device, `dev` builds and a rollback to an older tag show nothing.
- Map tiles are cached with `CacheFirst` (versioned tiles only). Style and font files use `StaleWhileRevalidate`. Place search is never cached.
- `/api/*` is excluded from the navigation fallback, so the API never returns the app shell.
- If a lazy chunk fails to load (for example after a deploy), the app reloads once and shows a retry message. The map has its own error boundary, so a map failure does not hide the itinerary.

## 8. Security controls

| Layer | Controls |
| :--- | :--- |
| Transport | HTTPS only, HSTS, `Referrer-Policy`, `Permissions-Policy`. |
| Browser | Strict CSP (`default-src 'self'`), `X-Content-Type-Options: nosniff`, frames blocked, no `dangerouslySetInnerHTML`. |
| API | Zod validation on every body and parameter, body size limit (1 MB), prepared statements only, same-origin requests (no CORS), `Cache-Control: no-store`, generic error messages. |
| Auth | See §4. |
| Dependencies | Only releases at least 7 days old. `npm audit` in CI and before every deploy. Dependabot with a 7-day cooldown. Install scripts are allow-listed. |
| Secrets | `.dev.vars` locally (not committed). Production secrets via `wrangler secret put`. CI uses two GitHub secrets for deployment only. |
| Feedback | `POST /api/feedback` ("Góp ý / Báo lỗi", issue #99): signed-in users only, Zod-checked (description ≤ 2,000 characters), 5 reports per user per hour (counter `feedback:<userId>` in `login_attempts`, kept a full hour by the sweep). The Worker opens a GitHub issue in this private repo with `GITHUB_FEEDBACK_TOKEN`, a fine-grained token limited to Issues on this repo. User text goes inside fenced blocks, so no Markdown, HTML or @mentions render. Trip data is never read; the route is masked (`/trip/…`) and quoted text in error lines is blanked. Token missing or rejected by GitHub (401/403/404) → 503; other GitHub 4xx, rate limits included → 502; both give the counted report back. GitHub 5xx or no answer (8 s timeout, dropped connection) → 504 "maybe sent", the report stays counted. |

## 9. Z-index scale

All floating layers take their value from `src/lib/z.ts`. The full ordered scale, with notes, is in [ui_ux_design.md §10](./ui_ux_design.md#10-z-index-scale).

## 10. Where things live

| Path | Purpose |
| :--- | :--- |
| `wrangler.jsonc` | Worker name, entry point, routes, D1 binding, SPA mode |
| `vite.config.ts` | Dev server and build plugins, PWA configuration |
| `worker/index.ts` | Hono app: middleware, routes, error handling |
| `worker/auth/` | Password hashing, sessions, rate limit |
| `migrations/` | Numbered SQL migrations, applied in order and never edited after release |
| `src/store/` | Zustand stores, sync engine, pure trip operations |
| `src/features/` | Screens and feature components |
| `src/lib/` | Pure helpers: dates, money, maps, expense statistics, import pipeline |
| `src/types/` | Types and Zod schemas shared by client and Worker |
| `src/lib/z.ts` | Z-index scale |
| `e2e/` | Playwright end-to-end tests |
| `docs/` | Documentation (this folder) |
