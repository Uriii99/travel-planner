# Changelog

🌐 **English** · [Tiếng Việt](changelog.vi.md)

Release history, newest first. Each version is a git tag `v*`; production runs the code of the newest tag. Dates are when the tag was created. Phase names match the [roadmap](roadmap.md).

## v0.9

- **2026-12-12 · v0.9.5** — In-app "Góp ý / Báo lỗi" from the account menu and the error screen: the report, with optional technical details and no trip content, opens a GitHub issue (5 per user per hour). ([#99](https://github.com/Uriii99/travel-planner/issues/99))
- **2026-12-12 · v0.9.4** — Login tagline, page and app descriptions now say what the app does for a trip: plan, keep bookings, track spending. Rolling back to an older version no longer shows "Đã cập nhật lên …". Documentation reorganised under `docs/`, README rewritten, GPL-3.0 license. ([#97](https://github.com/Uriii99/travel-planner/pull/97))
- **2026-12-12 · v0.9.3** — Renamed the app to *Sổ Tay Chuyến Đi*. Clearer login feature chips. The app now confirms an update: after a new version loads, it shows "Đã cập nhật lên vX.Y.Z" once. ([#98](https://github.com/Uriii99/travel-planner/pull/98))
- **2026-12-12 · v0.9.2** — Booking form: neutral start and end labels for type "Khác". Drag a chosen place's pin on the pick map without losing its name, address or link. Export the itinerary to Excel (`.xlsx`), one colour per day. The tag was created on the commit of [#96](https://github.com/Uriii99/travel-planner/pull/96), which is marked `[skip release]`. ([#93](https://github.com/Uriii99/travel-planner/issues/93), [#94](https://github.com/Uriii99/travel-planner/issues/94), [#95](https://github.com/Uriii99/travel-planner/issues/95))
- **2026-12-11 · v0.9.1** — Google Maps share links are located through VietMap and Goong first, then Photon. ([#91](https://github.com/Uriii99/travel-planner/issues/91), [#92](https://github.com/Uriii99/travel-planner/pull/92))
- **2026-12-11 · v0.9** — Map upgrade: new map style, place search and place picking. ([#90](https://github.com/Uriii99/travel-planner/pull/90))

## v0.8

- **2026-12-10 · v0.8.12** — Toast layout and colour fixed. Payment method set for booking expenses. ([#79–#82](https://github.com/Uriii99/travel-planner/pull/82))
- **2026-12-10 · v0.8.11** — The empty-day row keeps its two buttons together when it wraps. ([#77](https://github.com/Uriii99/travel-planner/pull/78))
- **2026-12-10 · v0.8.10** — Booking-only day layout, invalid date guard, no duplicate trip expenses, update gate for old builds. ([#71–#74](https://github.com/Uriii99/travel-planner/pull/75))
- **2026-12-09 · v0.8.9** — Stale trip link fixed, budget bar status, expense folding by phase. ([#66, #68, #69](https://github.com/Uriii99/travel-planner/pull/70))
- **2026-12-08 · v0.8.8** — Simpler expense report: total budget, average after the trip. ([#64](https://github.com/Uriii99/travel-planner/pull/64))
- **2026-12-07 · v0.8.7** — iOS date picker, dates without separators, address-first Google Maps links. ([#57–#59](https://github.com/Uriii99/travel-planner/pull/60))
- **2026-12-06 · v0.8.6** — UI-7: polish, CSS-only login, undo on delete, skeletons on first sync. ([#55](https://github.com/Uriii99/travel-planner/pull/55))
- **2026-12-06 · v0.8.5** — UI-6: expenses and the speed dial with in-place forms. ([#54](https://github.com/Uriii99/travel-planner/pull/54))
- **2026-12-05 · v0.8.4** — UI-5: Today screen with one primary action and a truthful day-progress bar. ([#51](https://github.com/Uriii99/travel-planner/pull/51))
- **2026-12-05 · v0.8.3** — UI-4: trips list as cards, coastal colour revision. ([#50](https://github.com/Uriii99/travel-planner/pull/50))
- **2026-12-05 · v0.8.2** — UI-3: itinerary timeline, day colours, keyboard use of the map. ([#49](https://github.com/Uriii99/travel-planner/pull/49))
- **2026-12-05 · v0.8.1** — UI-2: base components and frame. ([#48](https://github.com/Uriii99/travel-planner/pull/48))
- **2026-12-05 · v0.8** — UI-1: design tokens and the accessibility base. ([#47](https://github.com/Uriii99/travel-planner/pull/47))

## v0.7

- **2026-12-05 · v0.7.9** — Two-tab data loss, session revocation, account deletion, table width, update check for the PWA. ([#46](https://github.com/Uriii99/travel-planner/pull/46))
- **2026-12-04 · v0.7.8** — "Biển & hoàng hôn" palette. ([#39](https://github.com/Uriii99/travel-planner/pull/39))
- **2026-12-04 · v0.7.7** — "Kế hoạch" wording and the "Mực & giấy" palette. ([#38](https://github.com/Uriii99/travel-planner/pull/38))
- **2026-12-04 · v0.7.6** — Rebrand to *Sổ Tay Kế Hoạch*: login, new logo and home-screen icons. ([#37](https://github.com/Uriii99/travel-planner/pull/37))
- **2026-12-03 · v0.7.5** — Usernames are case-sensitive. ([#35](https://github.com/Uriii99/travel-planner/pull/35))
- **2026-12-03 · v0.7.4** — Google Maps share links are located without coordinates. ([#31](https://github.com/Uriii99/travel-planner/pull/31))
- **2026-12-03 · v0.7.3** — Session controls: sign out other devices, remember me, fresh start after a long absence. ([#29](https://github.com/Uriii99/travel-planner/pull/29))
- **2026-12-01 · v0.7.2** — Login version label moved. ([#28](https://github.com/Uriii99/travel-planner/pull/28))
- **2026-12-01 · v0.7.1** — The app version is shown in the UI. ([#27](https://github.com/Uriii99/travel-planner/pull/27))
- **2026-12-01 · v0.7** — UI-polish phase: login, time picker, dialogs, overflow and interaction fixes. ([#26](https://github.com/Uriii99/travel-planner/pull/26))

## v0.6

- **2026-12-01 · v0.6.4** — Fix a blank screen after deploy: the app asks before it activates a new service worker. ([#23](https://github.com/Uriii99/travel-planner/pull/24))
- **2026-11-30 · v0.6.3** — Mobile itinerary import: step bar, card preview, quick filters, summary before saving. ([#22](https://github.com/Uriii99/travel-planner/pull/22))
- **2026-11-30 · v0.6.2** — Quick expense form, booking ticket stubs, packing list add. ([#21](https://github.com/Uriii99/travel-planner/pull/21))
- **2026-11-30 · v0.6.1** — "Today" next-up card and itinerary touches. ([#18](https://github.com/Uriii99/travel-planner/pull/18))
- **2026-11-29 · v0.6** — Teal brand shell, photo login, trips grouped by phase, bottom navigation, sync status.

## v0.5

- **2026-11-29 · v0.5** — Itinerary import from Excel, Sheets, Word and CSV, with a preview and column mapping. Maps links are extracted.

## v0.4

- **2026-11-29 · v0.4** — Bookings, packing checklist with templates, budget report, duplicate trip and JSON backup.

## v0.3

- **2026-11-29 · v0.3** — Trip tracking: "Today" screen, activity status, PWA.

## v0.2

- **2026-11-28 · v0.2** — Multi-user sign-in, server sync through D1, offline-first across tabs, security hardening (atomic rate limit, reset code, token version).

## v0.1

- **2026-11-28 · v0.1** — Offline-first itinerary planner.

## v0.0

- **2026-11-28 · v0.0** — Project scaffold and first deploy.
