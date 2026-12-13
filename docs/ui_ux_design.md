# UI/UX Design

🌐 **English** · [Tiếng Việt](ui_ux_design.vi.md)

This document is the design reference for the Sổ Tay Chuyến Đi interface: principles, visual tokens, components, screens, states and accessibility rules. It describes the product as it is built today. Work that is planned but not done is listed in [§11](#11-open-items). The history of how each part was delivered is kept in [roadmap-history](roadmap-history.md).

**Last updated:** 12 Dec 2026, against release `v0.9.5`.

Related documents: [README](../README.md) · [Roadmap](roadmap.md) · [Architecture](architecture.md) · [Development guide](development.md)

> **Older code comments** cite `spec §x.y` or `ROADMAP`. Those point to the former `docs/UI_UX_SPEC.md` and `ROADMAP.md`, whose section numbers differ from this document. Read them at the last release that had them: `git show v0.9.3:docs/UI_UX_SPEC.md`, `git show v0.9.3:ROADMAP.md` (the roadmap's content now lives in [roadmap-history](roadmap-history.md)).

## Constraints

These are fixed and every change is checked against them:

- Running cost is zero. No paid services, no paid fonts, no image hosting.
- No web fonts. Text uses the system font stack.
- No UI library is added. Icons come from `lucide-react` only.
- No inline `style=` attributes that depend on runtime values (Content Security Policy). Colours for dynamic elements such as map markers are applied through classes.
- Offline first. Every write is saved locally before it is sent, and the data is namespaced per user.
- Time zone `Asia/Ho_Chi_Minh`. Currency VND.
- Maps show Vietnam's sovereignty correctly: no disputed boundaries, Vietnamese labels, and Hoàng Sa and Trường Sa labelled as Vietnamese.

## 1. Principles

1. **Thumb first.** On a phone, the main action sits in the lower third of the screen. Touch targets are at least 44 × 44 px. Nothing depends on a hidden gesture (swipe, long press) without a visible button that does the same.
2. **Today first.** During a trip, opening the app shows the next thing to do, not a list.
3. **Status is always visible.** Saved, saving, offline, conflict and error states are never hidden. Unsynced data is never lost silently.
4. **Vietnamese conventions.** Dates `dd/mm/yyyy` with the weekday ("Thứ 7"), money `1.500.000đ`, 24-hour time `14:30`. Short, natural Vietnamese copy, not machine translation.
5. **Undo over confirmation.** Reversible actions happen at once and offer "Hoàn tác". Confirmation is used only for actions that cannot be undone (deleting a trip, wiping local data).
6. **Light is a feature.** System fonts, Lucide icons, CSS-drawn charts and illustrations. Every addition states its cost in bundle size or precache size.

The app serves three moments: planning at a desk (a notebook with a table and a map side by side), travelling with one hand on a phone in sunlight and on weak mobile data (a dispatcher), and reviewing spending afterwards (a summary to copy and share).

## 2. Colour

### 2.1 Tokens

Tokens are defined once in `src/index.css` with Tailwind v4 `@theme`. Components use the class names (`bg-brand-400`, `text-ink`), never raw hex values.

| Token | Value | Use |
| :--- | :--- | :--- |
| `brand-400` | `#85CED1` | Primary button background (Aqua Splash) and selected day. Text on it is `brand-900` |
| `brand-500` | `#6BBEC2` | Hover |
| `brand-700` | `#176B70` | Links and brand text on light backgrounds (6.23:1). PWA `theme-color` |
| `brand-800` | `#115256` | Pressed state, dark surfaces (the "ended trip" card) |
| `brand-900` | `#0F3D42` | Text on `brand-400` (6.65:1). Never white text on aqua |
| `brand-50` / `brand-100` | `#EFF8F9` / `#E3F4F5` | Light tints and chip backgrounds |
| `accent-400` | `#E6B25A` | "Now" colour: today, the next activity, "N days left", the "Day 1" marker |
| `accent-950` | — | Text on accent surfaces (8.26:1) |
| `sage-500` / `sage-600` | `#059669` / `#047857` | Packing progress, done items. `sage-600` with white text (5.48:1) |
| `tomato-300` | `#FFA38A` | Decorative coral strip on some plan cards. Never used for errors |
| `paper` | `#F4F9F9` | Page background. Cards are white |
| `ink` | slate-800 | Primary text |
| `slate-500` | `#5F6E82` | Secondary text. The lightest grey used for text or icons |
| `line` | slate-200 | Dividers and card borders |
| `field` | `#808DA1` | Control borders (inputs, selects, checkboxes, toggles). 3.36:1 on white, WCAG 1.4.11 |
| `done` | `#16A34A` | Done, saved |
| `skipped` | `#94A3B8` | Skipped. Muted, not red: skipping is not an error |
| `warn` | amber-50 / amber-700 | Offline, import warnings, budget at 80% |
| `danger` | red-50 / red-600 | Conflicts, errors, over budget, deletion |
| `pick` | `#DC2626` | The point selected on the pick map |

Day colours are four CSS variables, `--color-day-1` to `--color-day-4`. Day `N` uses colour `((N − 1) mod 4) + 1`, so day 5 repeats day 1. The same colours are used on the map, the timeline and the Excel export.

### 2.2 Category colours

- **Activity categories:** Sightseeing `#0EA5E9` · Food `#F97316` · Transport `#8B5CF6` · Stay `#10B981` · Shopping `#EC4899` · Other `#64748B`. Each chip uses a pale tint of the colour for the background and the deep colour for text.
- **Expense categories** (`--color-cat-*`): Food coral `#F0617A` · Sightseeing aqua `#3FC1C9` · Transport amber `#EBAE45` · Stay mint `#3DBE8B` · Shopping and Other neutral teal-grey. Each category has a deep base colour for text and icons, and a bright fill for bars.

### 2.3 Rules

- Colour is never the only signal. Every status has an icon or a word as well (✓ done, ☁̸ offline, ⚠ conflict).
- One filled primary button per screen. Other actions are outlined or text.
- Red is for errors, destructive actions and over-budget states only.
- Text contrast is at least 4.5:1. Secondary text is `slate-500` or darker. `slate-400` is used only for borders and decoration.
- Dark mode is deferred. When it is built, it uses the tokens above and no `dark:` classes spread through components.

The palette is called **Aqua Splash**: aqua for the main actions, sand for "now", palm green for progress and done states, all on a cool paper background. Shapes are flat. There are no dark gradients and no frosted panels, except the blurred glass on the login scene.

## 3. Typography and layout

### 3.1 Typeface

The system font stack (`system-ui`) is used. It needs no download, has full Vietnamese diacritics on every platform, and works offline. Numbers that must line up (money, times, dates) use `tabular-nums`. Booking codes use `font-mono`.

### 3.2 Type scale

Sizes come from a 12 · 14 · 16 · 20 · 28 px scale.

| Role | Style | Example |
| :--- | :--- | :--- |
| Page title | `text-2xl font-bold` | "Kế hoạch của tôi" |
| Block title | `text-lg font-semibold` | "Ngày 1 · Thứ 7 08/08" |
| Body | `text-base` on phones, `text-sm` in the desktop table | Activity name |
| Secondary | `text-sm text-slate-500` | Place, note |
| Label | `text-xs` | Category chip, status |
| Hero figure | `text-3xl font-bold tabular-nums` | Next activity time, total spent |

No text is smaller than 12 px. Inputs use 16 px on phones, so iOS does not zoom when a field is focused.

### 3.3 Spacing, shape, depth, motion

- Spacing follows a 4 px grid. Page side padding is 16 px. Cards are separated by 8 px and padded by 12 px.
- Radius: dialogs and cards 16 px (`rounded-2xl`); buttons and inputs 12 px (`rounded-xl`); chips and badges fully round.
- Shadows only for floating things: the speed dial, dialogs, banners and toasts. Cards use a border, not a shadow.
- Motion is at most 150 ms and only signals a change. Timings: fast 120 ms, base 200 ms, exit 140 ms, easing `ease-brand`. Reduced-motion preferences disable it, except the spinner, which is the one sign that work is in progress.
- Anything that sticks to the bottom includes `safe-area-inset-bottom`.

## 4. Components

| Component | Where | Notes |
| :--- | :--- | :--- |
| `Button` | Everywhere | Variants primary, secondary, ghost, danger. Loading state shows a spinner, keeps its width, sets `aria-busy` and ignores a second press. Default `type="button"` |
| `Chip` | Categories, statuses, filters | Tints of the colour tokens. Always has text. Filter chips use `aria-pressed` |
| `EmptyState` | Empty lists | Icon, one sentence, one or two buttons. See §7 |
| `Toast` | After actions | One at a time, `role="status"`, hides after 5 seconds. Can carry one "Hoàn tác" action; its buttons are at least 44 px. On the trip screen it sits above the tab bar and the + button; elsewhere at the bottom edge. While the update bar is shown it lifts above it (also on desktop). Layers: `Z.toast` |
| `UpdateBar` | A new version is ready, or the server refuses this build | Bar at the bottom: "Có bản mới." with "Để sau" and "Tải lại", or amber "Cần cập nhật để đồng bộ" with "Cập nhật" (data stays on the device and is not sent). On the trip screen it keeps a right margin clear of the + button. Checks for a new version every 30 min and when the app returns (at most every 5 min); a check that cannot reach the server is retried once after 15 s. Layers: `Z.updatePrompt` |
| `Sheet` | Mobile choices and edits | Dialog anchored to the bottom with a drag handle. Drag the handle past 80 px to close; the close button is always present |
| `Dialog` | Forms and confirmations | Native `<dialog>`, focus trapped, returns focus on close, always has a label |
| `DateInput` | Every date | Always `dd/mm/yyyy` with the weekday |
| `TimeInput` | Every time | 24-hour. Typing masks `HH:MM` (`1830` becomes `18:30`). Out-of-range values are rejected at once. The clock button opens two scroll wheels (hours 0–23, minutes 0–59) |
| `MoneyInput` | Every amount | Accepts `50k`, `1tr5`, `2m`, `1.500.000`. Shows the parsed amount under the field. Limit 10¹² |
| `SpeedDial` | Trip screens, phones and desktop | One round `+` above the bottom bar with the add actions: Activity, Expense, Booking, Packing item. Hidden while a sync conflict needs attention |
| `SyncStatus` | Headers | Tappable. Shows Saved, Saving, Waiting to send, Offline, Conflict or Error, and opens a panel with the last successful sync and a "Sync now" button |
| `OfflineBar` | Below the header | Shown while offline: "Đang offline — mọi thay đổi vẫn được lưu trên máy này và tự gửi khi có mạng" |
| `TripHeaderActions` | Trip header | From `lg`: "Nhập" and "Xuất Excel" as labelled 40 px buttons. Below `lg`: one 40 px menu button (`ArrowDownUp`) opening a menu with "Nhập lịch trình" and "Xuất Excel" (48 px items) |
| `AccountMenu` | Header avatar | Sign out, sign out of other devices, delete local data |
| `ImportSteps` | Import dialog | Three steps: Source, Columns, Preview. Completed steps are buttons. Pasted text and Word files skip the Columns step |

Layers of the menus, banners and dialogs come from `src/lib/z.ts` only.

## 5. Layout and navigation

### 5.1 Shell

- **Header** (56 px, `Z.header`): on the trips list, the notebook icon, the name and `SyncStatus`. Inside a trip, a back button, the trip name with its dates (one line, truncated), the import and export controls, `SyncStatus`, and the account avatar.
- **Desktop (`lg` and up):** the five tabs sit under the header. Two columns on the itinerary: the timeline and the map.
- **Phones (below `lg`):** the five tabs are a fixed bottom bar with 22 px icons and 11 px labels, and the selected tab uses `brand-700` on `brand-50`. Content has enough bottom padding so the last card is not covered.

### 5.2 Tab order

Itinerary · Today · Bookings · Expenses · Packing (tab "Chuẩn bị"). Planning comes first because it is the base of the trip. An ongoing trip still opens on **Today**.

### 5.3 Trips list

- Header with the name, `SyncStatus` and the avatar. Actions "Nhập" and "Tạo".
- Trips are grouped by phase: **Đang đi** (current trip, highlighted, with the current day, the next activity time, the spending so far and a button "Xem lịch hôm nay"), **Sắp tới** (countdown in days, packing progress, activity count), **Đã qua** (collapsed, spending total).
- Each card has one ⋯ menu for less frequent actions: rename or change dates, duplicate (with a confirmation step when dates or bookings change), export JSON, delete.
- Empty state offers two equal routes: create a trip, or import from a spreadsheet.
- Install hint at the top, hidden once the app is installed.

### 5.4 Today

- Header band with day number of the total, weekday, number of activities done and money spent today.
- **Next activity card:** status label (In progress, Next, Anytime today, Not marked), time in large figures with minutes remaining, name, place, note up to two lines.
- Buttons in one row at the bottom of the card, in this order: **Directions** (outline, opens the external map), **Done** (the main action, `sage-600`), **Skip** (ghost). Each button is at least 48 px tall and never wraps.
- Done and skip show a toast with "Hoàn tác".
- The rest of the day is a list in time order, with completed items collapsed.
- When the day is finished, one line says so and names the first activity of tomorrow.

### 5.5 Itinerary

- **Day tabs:** weekday and number of activities. Today has a dot; the selected day is filled with `brand-400`. The tab row scrolls to the selected day. Empty days say "Trống".
- **Cards (phones and tablets):** a drag handle (44 px), time, category, name, place on one line, cost, and a note limited to one line with "Xem thêm" only when the note is truncated. A "Cost" button opens the expense form pre-filled with the activity.
- **Table (desktop):** fixed-width columns with the name column widest. Long text wraps. The table scrolls inside its frame below 56 rem rather than the page scrolling.
- **Map:** numbered markers in the order of the selected day, lines joining the stops, fit to bounds. Selecting a card highlights its marker and the reverse. On phones the page switches between the list and the map with one control. A line above the list summarises the map ("3/4 places on the map · 1 without coordinates · View map").
- Activities without coordinates are listed under the map with "Open link" and "Find coordinates" actions.
- **Route button:** "Lộ trình cả ngày" builds one directions link from the day's stops in order (skipped activities left out). A long day is split into "Lộ trình: Chặng 1, Chặng 2…", each leg starting where the previous one ended.
- **Empty day:** "No activity on this day" with "Add activity" and "Import into this day".
- Drag and drop reorders within a day and moves between days. Only the handle starts a drag.

### 5.6 Bookings

- Two groups: **Upcoming** and **Past** (by end time, or start time when there is no end; a hotel still in use stays upcoming).
- A booking is a ticket stub: type and name, departure time in large figures with the arrival, and a dashed tear line. Hotels and rentals show check-in and check-out times and the number of nights or days.
- The booking code is set in `font-mono`, is selectable, and has a "Copy" button of 44 px. After copying, the button turns green for a moment and a status message is read out. If copying fails, the screen explains how to select the code by hand.
- Rentals and hotels split their cost across days (see §6.2).

### 5.7 Expenses

- **Summary card** (white, thin border): caps label "Spent / Budget", the spent amount as the hero figure, "Remaining" directly below it (turns red with "Over budget by X" when exceeded), and a bar split by category with a legend.
- Adding an expense: the speed dial's "+ Expense", or the dashed "Add expense" button after the list. The amount field is first and focused when the form opens; Enter saves; the category is a row of icon buttons 56 px tall; the save button sits at the bottom of the sheet. The toast offers "Hoàn tác".
- **Report** is collapsed by default and opens with "View report" (`aria-expanded`). It contains a shareable text summary, a CSV export, the three groups (§6.3), spending by category for the whole trip and per day, by payment method, and the top five expenses.
- Filters are three rows of chips (category, payment method, day), each toggled by pressing again.

### 5.8 Packing list

- Progress "8 / 20 packed" with a bar, sticky at the top while scrolling.
- Packed items move to the bottom of their group and appear muted with a strike-through.
- The add field is sticky at the bottom of the screen on phones; pressing Enter adds the item and keeps the field focused.
- "Apply template" reports the result: "Added 6 items, 14 already in the list". Applying a template adds only missing items and never removes any.

### 5.9 Import

- Steps: **Source** (paste, file, spreadsheet, Word, text), **Columns** (only for tables: column mapping and sheet choice), **Preview**.
- Preview on phones is a list of cards; on desktop it is a table. Each row can be edited, excluded or checked. Filters: All, Has warnings, Not selected.
- The footer always shows a summary before saving, for example "Import 30 activities into 3 days · 27 expenses 10.713.362đ · 5 places with coordinates", computed by running the real import on the same rows.
- Choosing where to import: a new trip, or merge into an existing trip by day.
- The result can be undone.

## 6. Money and dates

### 6.1 Formatting

- Money: `1.500.000đ`. Input accepts shorthand (§4). Zero is shown as `0đ`.
- Dates: `dd/mm`, with the year when it differs from the current year. Weekdays: "Thứ 2" to "Thứ 7", "Chủ nhật".
- Times: 24-hour, `14:30`. A booking that ends the next day shows the day: `đến 16/01 05:30`.

### 6.2 Splitting costs

- A hotel is split by number of nights.
- A rental with a pick-up and return time is counted in whole 24-hour blocks, rounded up, with a minimum of one. Without times, the number of calendar days is used, counting both the pick-up and return days.
- Flights, buses, trains and other bookings are not split.
- Remainders go to the last day. Splits are capped at 60 days.
- The form shows the split under the price field, for example "Split over 3 days (15/01–17/01) · 130k per day".

### 6.3 Expense groups

Each expense belongs to exactly one group, decided in this order:

1. **Fixed**: created from a booking, or ticked as fixed.
2. **Outside the plan**: not fixed, and dated before the trip starts or after it ends.
3. **Variable**: everything else.

The three totals always add up to the total spent.

### 6.4 Budget figures

The summary offers up to three figures depending on the phase of the trip:

- *Per day, variable* (during the trip): variable expenses dated before today, divided by the number of days already finished. Today never counts, so the figure does not jump during the day.
- *Can still spend per day* (during the trip, with a budget): (budget − all spending) ÷ days left, counting today. One day left shows "Still available today"; over budget shows "Over budget by X" in red words, never a negative number.
- *Compared with budget* (after the trip): the average against (budget − fixed − outside the plan) ÷ days, showing whether the trip was cheaper or more expensive per day.

A "(i)" button explains the groups and the figures for the current phase.

Figures use the exact amount. Only estimated per-day values carry "~".

## 7. States

| Situation | Pattern | Example copy |
| :--- | :--- | :--- |
| Empty for the first time | Icon, one sentence, primary action | "No bookings yet · [Add a ticket or hotel]" |
| Empty because of a filter | One sentence and "Clear filter" | "No expenses match this filter · [Clear filter]" |
| Network failure for an online feature | Message where it happened, with "Try again"; the rest of the screen still works | "Could not find the place (offline?) · [Try again]" |
| Offline | `warn` bar and badge; the feature that needs the network is disabled with the reason | "Save template" disabled: "Needs a connection to save templates" |
| Sync conflict | `danger` banner with two clear choices | "Giữ bản của tôi" / "Dùng bản server" |
| Validation | Under the field, in Vietnamese, with the fix | "End time must be after start time" |
| Opening with no network and no local data | Server error screen with "Try again" and, when a signed-in copy exists, "Open data on this device" | — |
| Loading for the first time | Grey placeholder cards with `aria-busy` | — |
| Session expired while using the app | Back to sign-in; unsynced changes are kept; the sign-in screen says they will be sent after signing in again | — |

Copy: short and active, says what the user can do. Errors never blame the user and always give a way out: "Could not save to the server. Your changes are still on this device and will be sent when you are back online."

## 8. Login and account

- The sign-in screen is a full-bleed scene drawn with CSS only (desk, notebook, pencil, map, notes). The app ships no background image.
- Title "Sổ Tay Chuyến Đi", tagline "Lên kế hoạch, ghi lại đặt chỗ và theo dõi chi tiêu cho mỗi chuyến đi."
- Three feature chips: "Lịch trình theo ngày", "Chi tiêu & tổng kết", "Dùng offline · nhập từ Excel, Sheets".
- On phones, the form card is centred, the "Bảo mật & Offline" label is half-sunk into its bottom edge, and the chips sit below. On desktop the form is on the right.
- Tabs "Đăng nhập" and "Tạo tài khoản". "Quên mật khẩu?" sits on the same row as the "Ghi nhớ trên máy này" checkbox. The reset screen asks for a recovery code held by the app's administrator.
- Password counter under the field: "7/12" grows to "12/12 ✓". The only rule is at least 12 characters. Validation runs when the button is pressed and the message appears under the wrong field.
- Usernames are case-sensitive and cannot differ only by case.
- Errors: one generic sentence for wrong credentials; "Too many attempts, try again in about 15 minutes" when rate-limited.
- Username field: `autocapitalize="none"`, `autocomplete="username"`. Password: `current-password` or `new-password`.
- Account menu: username, then **Góp ý / Báo lỗi** (issue #99), a rule, the sign-out group, a rule, "Xóa tài khoản…", "Cài lên màn hình chính", and the version line outside the menu.
- "Góp ý / Báo lỗi" dialog: type picker "Báo lỗi" (default) / "Góp ý"; "Mô tả" with a visible label and an `n/2000` counter; "Kèm thông tin kỹ thuật" ticked by default with "Xem sẽ gửi gì" showing each field, recent error lines included; trip data is not read. While sending, "Hủy" / Esc / backdrop wait. Offline, "Gửi" is disabled with the reason and the draft is kept on the device. Sent → toast "Đã gửi, cảm ơn bạn!".
- Full-app error screen: "Tải lại" stays the primary button; a signed-in user also gets the secondary "Báo lỗi này", which opens the same dialog with the error attached and the description optional. After sending, the screen says "Đã gửi báo cáo, cảm ơn bạn!".

## 9. Accessibility

- Every icon-only button has a Vietnamese `aria-label` and a `title`.
- Focus is always visible (`focus-visible` ring of 2 px in `brand-700`).
- Dialogs have a label, trap focus and return it on close.
- Toasts and status messages use `role="status"`.
- Touch targets are at least 44 px. Chip and card targets are at least 40 px and are padded to 44 px.
- Text contrast is at least 4.5:1; interface borders are at least 3:1.
- Pinch zoom is never disabled.
- Motion respects the reduced-motion preference.
- The colour of a status is always repeated by an icon or a word.

## 10. Z-index scale

All floating layers take their value from `src/lib/z.ts`. Numbers are never typed in components.

```
mapControl 2 < mapPopup 3 (inside the map only)
cardMenu 20 = activityMenu 20 < dockedBar 30 < conflictBanner 40 < versionStamp 50
< stickyBar 900 = bottomNav 900 < header 1000 < fabScrim 1050 < fab 1100
< updatePrompt 1150 < accountMenu 1200 = toast 1200 < modal 1300
```

- The conflict banners and the invalid-data banner share one stack at `conflictBanner` (`SyncBadge`).
- The docked bar for adding items sits below the conflict banner, so the conflict buttons are always tappable.

## 11. Open items

These items are planned or known, but not yet built:

| Item | Status | Notes |
| :--- | :--- | :--- |
| Visual check of the fixed-column desktop table | To verify | Done in code, needs a screenshot pass on a real desktop |
| Dark mode | Deferred | Build once through the tokens, not per component |
| Reading text from photos | Planned (phase 12) | Needs an in-browser OCR engine; the import pipeline does not read images yet |
| Collapsed map above the itinerary list on phones | Not planned | Rejected: the map canvas captures vertical scrolls and uses a lot of battery |
| Wording: trip-only terms ("Chuyến đi", "Tạo chuyến đi") still appear in several places | Open | A wording decision is needed before changing it everywhere |
| Installed PWA name | Depends on the device | Android updates the name after the new service worker runs; iOS needs a fresh install from Safari |

## 12. Changing this document

- Update the relevant section in the same pull request as the code change. Mention the release tag in the section header when a behaviour changes.
- Keep the English and Vietnamese versions in step. The Vietnamese text is the reference for copy wording.
- Historical per-phase decisions go to [roadmap-history](roadmap-history.md), not here.
