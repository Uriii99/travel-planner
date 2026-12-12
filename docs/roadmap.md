# Roadmap

🌐 **English** · [Tiếng Việt](roadmap.vi.md)

This page shows the status of each phase. Release details are in the [changelog](changelog.md). The full history of each phase (tasks, acceptance checklists and decisions) is kept in [roadmap-history.md](roadmap-history.md), in Vietnamese.

Status as of **12 Dec 2026**. "Released" means a tag `v*` exists and production runs that code.

## Phases

| Phase | Scope | Release | Status |
| :--- | :--- | :--- | :--- |
| A | Preparation: Node.js, Cloudflare account, GitHub repository | — | Done |
| 0 | Project setup, platform security baseline, first deploy | `v0.0` | Released |
| 1 | Itinerary planner: days, activities, drag and drop, table view, map, Google Maps links | `v0.1` | Released |
| 2 | Sign-in, API and D1 sync, offline and online handling | `v0.2` | Released |
| 3 | Trip tracking: "Today" screen, activity status, quick expenses, PWA | `v0.3` | Released |
| — | Use the app on a real trip and collect feedback | — | Pending (owner) |
| 4 | Expense summary, bookings, packing checklist, duplicate and JSON backup | `v0.4` | Released |
| 5 | Import itineraries from Sheets, Excel, Word, CSV, text and JSON | `v0.5` | Released |
| 6 | UI upgrade: teal brand shell, bottom navigation, mobile import flow | `v0.6` – `v0.6.4` | Released |
| 7 | UI polish: login, time picker, dialogs, session controls, bug fixes | `v0.7` – `v0.7.9` | Released |
| 8 | UI/UX redesign "Trip on the map": design tokens, timeline, day colours, accessibility | `v0.8` – `v0.8.12` | Released |
| 9 (map) | Map and place upgrade: VietMap and Goong lookups, place picking, draggable pins | `v0.9` – `v0.9.4` | Released |
| 9 (export) | Itinerary export to Excel with one colour per day | `v0.9.2` | Released |
| 12 | Split costs, share links, PDF export, file attachments (R2), OCR for photos | — | Not started |
| 10 | AI itinerary suggestions and AI-assisted import of unstructured text | — | Not started |
| 11 | Wider sign-up and passwords: Google sign-in, Cloudflare Turnstile on every sign-up path, daily and total sign-up limits, set or change password (design to be approved first) | — | Not started |

## Next up

1. Use the app on a real trip and record the problems found.
2. Phases 10, 11 and 12 are planned after that feedback. Scope is set when work starts.

## Working agreements

- Each phase ends with a usable release.
- Each change goes through a pull request with green CI. Nothing is pushed directly to `main`.
- Phase order: planning core → sync → trip tracking → utilities → AI.
