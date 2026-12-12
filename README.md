# ✈️ Sổ Tay Chuyến Đi (Trip Notebook)

🌐 **English** · [Tiếng Việt](README.vi.md)

**Plan the trip, keep its bookings and track its spending — one notebook per journey.**
Day-by-day itinerary, maps, bookings, expenses and packing — instead of Sheets + Google Maps + scattered notes.
Data syncs automatically and stays viewable and editable when you're offline.

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020)
![React](https://img.shields.io/badge/React-19-61dafb)
![Cost](https://img.shields.io/badge/cost-%240%20(personal%20scale)-success)

<p align="center">
  <img src="docs/screenshots/login-desktop.webp" alt="Sign-in screen on desktop" width="720">
</p>
<p align="center">
  <img src="docs/screenshots/login-mobile.webp" alt="Sign-in screen on a phone" width="260">
</p>

> Detailed roadmap: [Roadmap](./docs/roadmap.md) · How we work: [Development guide](./docs/development.md) · Architecture: [Architecture](./docs/architecture.md) · UI design: [docs/ui_ux_design.md](./docs/ui_ux_design.md)

---

## 🧭 Overview

| | |
| :--- | :--- |
| **Who it's for** | Travellers planning alone or with a small group, mostly within Vietnam. |
| **What problem it solves** | Plans scattered across apps, no view of the route, forgotten bookings, hard-to-track spending on the road. |
| **What's different** | A map per day, bookings shown on the right day, expenses tied to activities, and offline use on a phone. |
| **Scope** | Personal use. Currency VND, time zone `Asia/Ho_Chi_Minh`. |

---

## ✨ Features

### 🗓️ Planning
- **Trips and day-by-day itinerary:** create a trip, days are generated from its dates, add timed activities with a place, category and planned cost. Drag to reorder or move between days.
- **Route map:** numbered markers in day order, lines joining the stops; tapping a card or a marker selects it on both.
- **Three ways to find a place:** type a name, paste a Google Maps link (coordinates are read automatically), or pick a point on the map.
- **Bookings:** flights, trains, buses, hotels and car rentals — with departure and arrival times, a booking code (tap to copy), a place and a price. They appear on the right day of the itinerary.
- **Packing list:** checklist grouped by category; save templates to reuse on any device.
- **Duplicate and backup:** duplicate an old trip, export/import a full JSON backup.

### 🧳 On the trip
- **"Today" screen:** the next thing to do, today's bookings, and a Google Maps directions button.
- **Status:** Not yet · Done · Skipped; quickly move a skipped activity to another day.
- **Journal:** a note about each place you visit.
- **Offline:** install as an app (PWA); view and edit without a connection, and sync when you're back online.
- **Updates:** after the app updates, it shows "Đã cập nhật lên vX.Y.Z" once.

### 💸 Expenses
- **Quick entry:** type `50k`, `1tr2`, `1.5tr` and it becomes a number.
- **Summary:** total spent, what's left of the budget, average per day, biggest expenses; split by category and payment method.
- **Charts:** budget progress bars (yellow from 80%, red when over), drawn with plain CSS.
- **Reports:** copy a text summary to share, or export a CSV that opens in Excel.

### 📥 Import an existing plan
- Paste from Google Sheets/Excel, or open a `.csv`, `.xlsx`, `.docx`, `.txt`, `.md` or `.json` file.
- Columns (date, time, activity, place, cost) are recognised automatically; a **preview** always comes before saving.
- Files are read **in your browser**; nothing is sent to a server or third-party service.
- Limits: files up to 5 MB, up to 2,000 rows. Text in photos is not read yet (copy it with Google Lens, then paste).

---

## 📱 Platforms

| Platform | How to use | Notes |
| :--- | :--- | :--- |
| 💻 Desktop | Open in a browser and sign in | Two columns: itinerary + map |
| 📱 Phone | Open in a browser, **Add to Home Screen** | Bottom tab bar, one-hand use |
| 🌐 Offline | Automatic after the first visit | Edit offline, syncs later |

No app-store install needed. It runs on Cloudflare, with no server of its own to maintain.

---

## 🔄 Usage flow

```mermaid
flowchart LR
    A[Create a trip] --> B[Plan the itinerary by day]
    B --> C[Add bookings & packing]
    B --> D[Check the map & route]
    C --> E{On the trip}
    D --> E
    E --> F[Today: what's next]
    F --> G[Mark Done / Skipped]
    F --> H[Log expenses & journal]
    H --> I[Summary & export]
    G --> I
```

To import an existing plan: **Import → preview → merge into a new trip or an existing one**.

---

## 📖 User guide

Step-by-step instructions for the main features (sign-up, trips, itinerary, bookings, the Today screen, expenses, import and export) are in [docs/user-guide.md](./docs/user-guide.md).

## 🏗️ Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser (React PWA)"]
        UI[React UI] --> Store[Zustand]
        Store --> IDB[(IndexedDB<br/>offline copy)]
    end
    subgraph Cloudflare["Cloudflare"]
        Worker[Worker · Hono + Zod] --> D1[(D1 · SQLite<br/>primary data)]
        Assets[Static Assets]
    end
    Store -- "sync" --> Worker
    Browser -. "map tiles" .-> OFM[OpenFreeMap]
    Browser -. "place search" .-> Photon[Photon / OSM]
    Worker -. "Google Maps link lookup<br/>(/api/geo/resolve)" .-> Geo[VietMap → Goong → Photon]
```

- **D1 is the primary data store.** IndexedDB is a local copy for fast loading and offline use.
- The UI and the API share one domain; sign-in uses a cookie session.

---

## 🛠️ Tech stack

| Layer | Technology |
| :--- | :--- |
| Infrastructure | Cloudflare Workers + Static Assets, D1 (`wrangler`) |
| API | Hono, Zod |
| UI | React, TypeScript, Vite, Tailwind CSS, Lucide Icons |
| State & offline | Zustand, IndexedDB (`idb-keyval`), `vite-plugin-pwa` |
| Maps | MapLibre GL, OpenFreeMap (OSM data, free, no key) |
| Place search | Photon (OSM) in the browser; Google Maps link lookup in the Worker: VietMap → Goong (when keys are set) → Photon |
| File import | `papaparse`, `fflate`, `saxen` (run in the browser) |
| Drag and drop | `@dnd-kit` |
| Testing | Vitest, Playwright (e2e) |

No web fonts, and no chart library: charts are drawn with CSS.

---

## 🚀 Quick start

```bash
npm ci                    # install dependencies (Node 24 or newer)
npm run db:migrate:local  # create the local database
npm run dev               # run the app at http://localhost:5173
```

Checks before pushing code:

```bash
npm run check      # typecheck + lint + format + unit tests
npm run test:e2e   # end-to-end tests (Playwright)
npm run build      # production build
```

Secrets (`.dev.vars` for local, `wrangler secret put` for production) and the deploy process: see [Development guide](./docs/development.md).

---

## 🔐 Security

| Area | How it works |
| :--- | :--- |
| Sign-in | Multiple accounts; sign-up needs an **invite code**. Passwords ≥ 12 characters, hashed with PBKDF2-SHA256 (600k rounds) in D1. |
| Session | `__Host-session` cookie, HMAC-signed, `HttpOnly`, `Secure`, `SameSite=Strict`, 30 days. A password reset invalidates all older sessions. |
| Brute force | Rate limits per IP and per username; identical error messages for every failed case. |
| Data | Every API input validated with Zod, prepared statements only, data filtered by `user_id`. |
| Browser | Strict CSP (`default-src 'self'`), HSTS, no iframes. |
| File import | Read entirely on the client; size limits; zip-bomb and XXE protection. |

Details and operations (invite code, reset code, monitoring): see the security section in [Architecture](./docs/architecture.md).

---

## 🗺️ Status & roadmap

- ✅ Planning, itinerary, bookings, expenses, packing, offline, import from Sheets/Excel/Word.
- ✅ UI/UX redesign (phase 8) and map upgrade with Excel export (phase 9), see the [UI/UX design](./docs/ui_ux_design.md).
- 🚧 Next: use the app on a real trip and collect feedback.
- 🔜 Splitting group costs, read-only share links, PDF export, real routes, AI suggestions and AI-based import.

Details per phase: [Roadmap](./docs/roadmap.md).

---

## 📄 License

Released under the [GNU General Public License v3.0 or later](LICENSE) (`GPL-3.0-or-later`). Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
