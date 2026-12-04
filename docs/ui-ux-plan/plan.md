# Kế hoạch cải thiện UI/UX — Sổ Tay Kế Hoạch

> **Based on commit:** `3ca47956f91796822a61b27494edf69dc5772968` — _fix: travel palette "Biển & hoàng hôn" — sea, sunset, sand and palm (#39)_ — 2026-12-04 18:04 +0700.
> Nếu code đổi nhiều sau commit này, cần soát lại các mục audit và số dòng.

**Phạm vi:** chỉ lớp trình bày (màu, chữ, khoảng cách, bố cục, icon, kiểu thành phần, chuyển động nhẹ). **Giữ nguyên 100% tính năng**: đăng nhập, CRUD kế hoạch, lịch trình, hoạt động, bản đồ, chi tiêu, nhập file, đặt chỗ, hành lý, đồng bộ offline. Không đổi route, API, schema D1 hay data model. Không thêm thư viện UI.

Stack hiện tại: React 19 + Tailwind v4 (token trong `@theme` ở `src/index.css`, không có `tailwind.config`), icon `lucide-react`, font hệ thống (quy tắc dự án: **không font web**), CSP không cho `style=` viết tay, z-index lấy từ `src/lib/z.ts`.

Công cụ dùng để lập kế hoạch:
- Skill `ui-ux-pro-max`: thang ưu tiên (trợ năng → chạm → hiệu năng → phong cách → bố cục → chữ/màu).
- Pattern tham khảo, chỉ lấy cảm hứng, không sao chép:
  - **Wanderlog**: lịch trình theo ngày có màu, bản đồ đi kèm.
  - **TripIt**: dòng thời gian gọn.
  - **Airbnb / Google Trips**: thẻ rộng, bóng mềm.
  - **Notion**: tối giản, chữ là chính.

---

## 1. Audit hiện trạng

Ảnh chụp app thật trên commit trên: `npm run dev` + D1 local, tài khoản thử, 3 kế hoạch mẫu nhập qua chính tính năng "Nhập file sao lưu". Desktop 1280×800, điện thoại 390×844.

| Màn | Ảnh |
|---|---|
| Đăng nhập | [01-login-d](before/01-login-d.jpg) · [01-login-m](before/01-login-m.jpg) |
| Danh sách (trống / có dữ liệu) | [02-list-empty-d](before/02-list-empty-d.jpg) · [03-list-d](before/03-list-d.jpg) · [03-list-m](before/03-list-m.jpg) |
| Hôm nay | [04-today-d](before/04-today-d.jpg) · [04-today-m](before/04-today-m.jpg) |
| Lịch trình (thẻ / bảng / bản đồ) | [05-plan-d](before/05-plan-d.jpg) · [05-plan-m](before/05-plan-m.jpg) · [05b-plan-map-m](before/05b-plan-map-m.jpg) · [06-plan-table-d](before/06-plan-table-d.jpg) |
| Đặt chỗ | [07-bookings-d](before/07-bookings-d.jpg) · [07-bookings-m](before/07-bookings-m.jpg) |
| Chi tiêu (+ báo cáo) | [08-expenses-d](before/08-expenses-d.jpg) · [08-expenses-m](before/08-expenses-m.jpg) · [09-expenses-report-d](before/09-expenses-report-d.jpg) |
| Hành lý | [10-checklist-d](before/10-checklist-d.jpg) · [10-checklist-m](before/10-checklist-m.jpg) |
| Hộp thoại | [12-activity](before/12-dialog-activity-d.jpg) · [13-trip](before/13-dialog-trip-d.jpg) · [14-expense](before/14-dialog-expense-d.jpg) · [14b-booking](before/14b-dialog-booking-d.jpg) · [15-import](before/15-dialog-import-d.jpg) |
| Khác | [16-account-menu-d](before/16-account-menu-d.jpg) · [17-not-found-d](before/17-not-found-d.jpg) |

![Hiện trạng · Hôm nay trên điện thoại (390 px)](before/04-today-m.jpg)

### Phát hiện

Mức: **A** = trợ năng / độ tương phản (bắt buộc đạt AA), **H** = cao, **M** = trung bình, **L** = thấp.

| # | Mức | Vấn đề | Ảnh | Vị trí trong code |
|---|---|---|---|---|
| F1 | A | Chip loại hoạt động ("Tham quan" xanh trời trên nền 10%) chỉ đạt **~2.6:1** | 05-plan-*, 06 | `src/features/itinerary/categories.ts:9-14` |
| F2 | A | Món hành lý đã tick dùng `opacity-60` + `text-slate-500` + gạch ngang, hiệu dụng **~2.5:1** | 10-checklist-* | `src/features/checklist/ChecklistView.tsx:274,299` |
| F3 | A | 26 chỗ dùng chữ **9–11 px** (`text-[9px]`, `[10px]`, `[11px]`), dưới mức 12 px tối thiểu; nhãn thanh tab đáy 11 px | mọi màn | `grep text-\[1?[0-9]px\]`; vd `TripPage.tsx:126` |
| F4 | H | Thẻ "Đang đi": **chỉ nút** "Xem lịch hôm nay" bấm được, tên và phần thẻ không phải link. Thẻ "Sắp tới" thì cả thẻ là link → không nhất quán (đã xác nhận khi chạy E2E) | 03-list-* | `src/features/trips/TripsPage.tsx:272-297` |
| F5 | H | Hôm nay: thẻ "Tiếp theo" xếp **Chỉ đường · Đã đi · Bỏ qua**, nhưng thẻ trong danh sách lại **Đã đi · Bỏ qua · Chỉ đường**. Ba kiểu nút (teal đặc, xanh lá đặc, viền) cạnh tranh nhau | 04-today-* | `src/features/today/TodayView.tsx:416-435` vs `548-566` |
| F6 | H | Thẻ hoạt động có 5 thao tác ngang hàng (Google Maps, Chỉ đường, Chi phí, Sửa, Xóa). Trên điện thoại chỉ còn **5 icon xám không nhãn** → khó đoán, hàng nút nặng hơn tiêu đề | 05-plan-m | `src/features/itinerary/ActivityCard.tsx:57,263-300` |
| F7 | H | Hệ thống chữ không có thang: tiêu đề trang `text-2xl`, tiêu đề thẻ lúc `text-lg`, lúc `font-medium` thường → **thứ bậc yếu**; không có token cỡ chữ trong `@theme` | 03, 05, 08 | `src/index.css` (`@theme` chỉ có màu) |
| F8 | M | **6 kiểu bo góc** (`rounded`, `-md`, `-lg`, `-xl`, `-2xl`, `-full`; 68 `xl` / 58 `lg` / 21 `2xl`…) và **9 độ rộng tối đa** (`max-w-xs` … `7xl`) → thẻ, nút, ô nhập trông "lệch" giữa các màn | mọi màn | `grep rounded-` / `max-w-` |
| F9 | M | Chi tiêu: 3 ô `<select>` xếp 2+1 (ô "Ngày" lẻ loi), kiểu khác hẳn chip/segmented ở chỗ khác | 08-expenses-* | `src/features/expenses/ExpensesView.tsx:70` |
| F10 | M | Cùng hành động "ghi chi tiêu" có **2 màu**: nút rộng teal ở tab Chi tiêu, FAB vàng cát ở các tab khác | 08 vs 04/05 | `BudgetReport.tsx:138`, `components/ui.ts` (`FAB_*`) |
| F11 | M | Hộp thoại Ghi chi tiêu: danh mục đang chọn tô **teal**, phương thức thanh toán đang chọn tô **slate-700** → hai kiểu "đang chọn" trong một form | 14-dialog-expense | `ExpenseForm.tsx:135,155` |
| F12 | M | Hộp thoại Đặt chỗ: nhãn **"Địa điểm (tuỳ chọn)"** rồi ngay dưới lại **"Địa điểm"** (lặp nhãn); 5 nút loại `text-xs` chật | 14b-dialog-booking | `BookingForm.tsx:200` + `PlaceField.tsx:156` |
| F13 | M | Danh sách ngày cuộn ngang bị **cắt ở mép** ("ứ 5 · 3 HĐ") mà không có gợi ý còn nội dung | 05-plan-m | `DayTabs.tsx:29` |
| F14 | L | Trang 404 chỉ có một dòng chữ + link, không header/logo → như lỗi trắng trang | 17-not-found | `src/components/NotFound.tsx` |
| F15 | L | Màu "chip giờ" ở Hôm nay đổi theo loại (cam / xanh) nhưng không có chú thích → người dùng hiểu nhầm là trạng thái | 04-today-* | `TodayView.tsx` (chip giờ) |
| F16 | L | Độ rộng nội dung desktop nhảy giữa các tab: Lịch trình `max-w-7xl`, các tab khác `max-w-2xl` giữa màn, danh sách `max-w-5xl` | 04-d vs 05-d | `TripPage.tsx:139-161`, `TripsPage.tsx:111` |

Ghi nhận thêm, **không** thuộc lớp trình bày (xem mục 6): bản đồ desktop là một khối xám trống trong 1–2 giây đầu (chưa có trạng thái đang tải), ảnh [05-plan-d](before/05-plan-d.jpg).

---

## 2. Ba hướng thiết kế

Cả ba hướng đều làm được bằng Tailwind v4 + lucide-react hiện có, **không font web, không ảnh mới**. Mockup HTML độc lập nằm trong [`mockups/`](mockups/): mở trực tiếp bằng trình duyệt, không cần mạng. Icon được sinh từ chính `lucide-react` của dự án (`mockups/icons.js`). Mỗi hướng mockup 3 màn: danh sách, lịch trình một ngày, chi tiêu. Số ① ② … trên hình được giải thích ngay dưới mỗi điện thoại.

### A · "Hành trình trên bản đồ" (Wanderlog / TripIt), **khuyên dùng**

- **Mood:** năng động, rõ thời gian, "đang trên đường".
- **Màu:** giữ nguyên "Biển & hoàng hôn" vừa chốt (#39). Thêm **màu theo ngày** cho số thứ tự và marker.
- **Chữ:** thang 5 cấp (mục 3), font hệ thống.
- **Icon:** lucide, nét 2 px, luôn kèm nhãn ở hành động chính.
- **Bố cục:**
  - Lịch trình = **dòng thời gian**: cột giờ, đường ray, chấm số màu theo ngày.
  - Dải lộ trình (số điểm có tọa độ) thay dòng "5/5 điểm".
  - Thẻ hoạt động có **1 nút chính + menu ⋯** (Sửa, Xóa, Google Maps, Chi phí: đủ như cũ).
  - Chi tiêu: **số "còn lại" là số chính**, lọc bằng chip.
  - Cả thẻ "Đang đi" bấm được.

![Phương án A](mockups/A-hanh-trinh.png)

### B · "Bưu thiếp" (Airbnb / Google Trips)

- **Mood:** ấm, thư thả, "tạp chí du lịch".
- **Màu:** san hô thành màu chính, biển thành màu "lúc này" (đảo vai trò so với hiện tại).
- **Bố cục:**
  - Thẻ không viền, bóng mềm, bo 22 px, nút tròn.
  - Mỗi kế hoạch có **"bìa" vẽ bằng CSS** (biển/núi) + **tem ngày**.
  - Tiêu đề 18–32 px, ô icon 52 px.
  - Báo cáo danh mục lên đầu tab Chi tiêu dạng ô.

![Phương án B](mockups/B-buu-thiep.png)

### C · "Sổ tay tối giản" (Notion / TripIt)

- **Mood:** trung tính, như sổ giấy kẻ dòng.
- **Màu:** nền trắng/đá, chỉ màu biển cho thứ bấm được; FAB đen.
- **Bố cục:**
  - Danh sách dạng **dòng có đường kẻ mảnh**.
  - Thao tác dạng link chữ.
  - Chi tiêu dạng bảng số.

![Phương án C](mockups/C-so-tay-toi-gian.png)

### So sánh và khuyến nghị

| | A · Hành trình | B · Bưu thiếp | C · Tối giản |
|---|---|---|---|
| Hợp app du lịch | **Cao**: thời gian + lộ trình là cốt lõi chuyến đi | Cao về cảm xúc, yếu về "đang ở đâu, tiếp theo gì" | Thấp: mất chất du lịch vừa chọn |
| Effort | Trung bình (3–4 màn đổi bố cục) | **Cao**: đổi màu chính lần 3, bóng/bo mọi thành phần, bìa CSS | **Thấp** |
| Rủi ro | Thấp: giữ token màu, E2E chủ yếu theo nhãn | Cao: đổi màu chính → logo/icon/test màu đổi lại; thẻ to → ít nội dung trên 360 px | Thấp về code; rủi ro "nhạt", người dùng thấy lùi |
| Dùng một tay / offline | Tốt: nút chính to, ít icon trơ | Tốt nhưng phải cuộn nhiều | Kém: link chữ nhỏ, khó bấm |
| Trợ năng | Tốt (ít icon không nhãn, cỡ chữ ≥ 12) | Tốt | Link chữ 12–13 px sát ngưỡng |

**Khuyên dùng A**, vì:
1. Giữ nguyên bảng màu vừa chốt nên không xáo trộn lần nữa.
2. Giải quyết trực tiếp các phát hiện nặng nhất: F4, F5, F6, F7, F9, F10.
3. Pattern "dòng thời gian + màu ngày + bản đồ" là thứ người dùng app du lịch quen tay.
4. Chia được thành các PR nhỏ.

Có thể **mượn từ B** hai chi tiết rẻ: tab ngày gạch chân và ô icon theo loại ở dòng chi tiêu (đã có trong mockup A ③⑦).

---

## 3. Token cho phương án A (Phase 1)

![Token phương án A](mockups/tokens.png)

**Màu:** giữ nguyên `@theme` hiện có, đã kiểm tương phản (xem ảnh). Phase 1 chỉ bổ sung:

```css
@theme {
  /* thang chữ: tên → cỡ / dòng; dùng text-display, text-title… */
  --text-display: 1.75rem;  --text-display--line-height: 2.125rem;  /* 28/34 */
  --text-title:   1.25rem;  --text-title--line-height:   1.75rem;   /* 20/28 */
  --text-body:    1rem;     --text-body--line-height:    1.5rem;    /* 16/24 */
  --text-small:   0.875rem; --text-small--line-height:   1.25rem;   /* 14/20 */
  --text-caption: 0.75rem;  --text-caption--line-height: 1rem;      /* 12/16 — nhỏ nhất */
  /* bo góc: 4 mức thay 6 */
  --radius-chip: 0.5rem;  --radius-btn: 0.75rem;  --radius-card: 1rem;
  /* bóng */
  --shadow-card: 0 1px 2px rgb(28 25 23 / 0.06);
  --shadow-float: 0 8px 24px rgb(28 25 23 / 0.12);
  /* màu theo ngày (marker + số thứ tự), lặp sau 5; luôn đi kèm số */
  --color-day-1: #0e7490; --color-day-2: #c9402a; --color-day-3: #8a5f25;
  --color-day-4: #047857; --color-day-5: #6d28d9;   /* chữ trắng 4.9–7.9:1 */
}
```

- **Chip loại hoạt động (F1):** đổi sang cặp nền `-50` / chữ `-700` (≥ 4.5:1) cho 6 loại, giữ đúng sắc độ nhận diện.
- **Độ rộng:** 3 mức là trang đọc `max-w-2xl`, danh sách `max-w-5xl`, lịch trình + bản đồ `max-w-7xl`.
- **Khoảng cách:** lưới 4 px. Lề trang 16, giữa thẻ 12, giữa khu 24.

---

## 4. Phase plan (mỗi phase = 1 PR `fix:`)

Mọi phase:
- không đụng `worker/`, `src/lib/api.ts`, store/ops (trừ khi chỉ đổi class);
- giữ nguyên route;
- E2E (`e2e/`) phải pass. Nếu selector đổi thì thêm `data-testid` hoặc sửa test, **không xóa test**.

### Phase 1 · Design tokens (ít thay đổi nhất, tác động lớn nhất)
- **File:**
  - `src/index.css`: thêm token chữ, bo góc, bóng, màu ngày.
  - `src/features/itinerary/categories.ts`: màu chip loại (F1).
  - Thay 26 chỗ `text-[9–11px]` → `text-caption` (F3), chủ yếu ở `TripPage.tsx`, `TodayView.tsx`, `BudgetReport.tsx`, `ExpensesView.tsx`, `LoginPage.tsx`.
- **Rủi ro:** nhãn thanh tab đáy 11 → 12 px có thể rớt dòng ở 360 px; chip loại đổi màu có test so class.
- **Verify:** `npm run check`; chụp 360/390/1280 so với `before/`; script tương phản (mọi cặp chữ/nền dùng thật ≥ 4.5:1, icon ≥ 3:1).

### Phase 2 · Thành phần cơ bản (primitives)
- **File:**
  - `src/components/ui.ts`: `BUTTON_CLS`, `CHIP_TONE`, `FAB_*`; thêm `CARD_CLS`, `INPUT_CLS`, `SEGMENT_*`.
  - `Button.tsx`, `Chip.tsx`, `Dialog.tsx`, `EmptyState.tsx`.
  - Gom `inputCls` lặp lại ở `LoginPage.tsx`, `BookingForm.tsx`, `ActivityDialog.tsx`, `TripFormDialog.tsx`.
  - Một kiểu "đang chọn" cho segmented (F11, `ExpenseForm.tsx`).
- **Rủi ro:** nhiều file nhưng chỉ đổi class. Test `polish.test.tsx` / `ui3.test.tsx` có kiểm class → cập nhật theo.
- **Verify:** như Phase 1, thêm Tab bàn phím qua từng hộp thoại (vòng focus thấy rõ).

### Phase 3 · Lịch trình (màn quan trọng nhất)
- **File:**
  - `ActivityCard.tsx`: dòng thời gian, 1 nút chính + menu ⋯ (F6).
  - `SortableActivityCard.tsx`: giữ tay nắm kéo 44 px.
  - `DayTabs.tsx`: chấm màu ngày, gợi ý cuộn ở mép (F13).
  - `DayHeader.tsx`, `TripPage.tsx`: dải lộ trình, độ rộng (F16).
  - `ActivityTable.tsx`: chỉ chữ/màu.
  - `src/index.css` `.mk-*` + `TripMap.tsx`: marker màu theo ngày (đang xem một ngày nên chỉ đổi class / `line-color`).
- **Ràng buộc:** menu ⋯ dùng hằng số `Z` mới trong `z.ts`. Mọi thao tác cũ vẫn tới được trong ≤ 2 chạm (Xóa + hoàn tác, Sửa, Maps, Chỉ đường, Chi phí). Kéo-thả và thao tác bàn phím giữ nguyên.
- **Rủi ro:** E2E `trip-flow.spec.ts` bấm "Thêm hoạt động" (không đổi). Unit test tìm nút "Sửa"/"Chi phí"/`Xóa <tên>` theo nhãn → giữ `aria-label` y hệt.
- **Verify:** test kéo-thả (`dnd.test.ts`), xóa + hoàn tác + focus; chụp 360/390/1280.

### Phase 4 · Danh sách kế hoạch
- **File:** `TripsPage.tsx`: cả thẻ "Đang đi" là link (F4), thanh tiến độ ngày, dải lộ trình, độ rộng.
- **Rủi ro:** link lồng nút ⋯ → giữ `stopPropagation` như thẻ "Sắp tới".
- **Verify:** E2E `home`/`login`/`trip-flow`; bàn phím Tab qua thẻ.

### Phase 5 · Hôm nay
- **File:** `TodayView.tsx`: một thứ tự nút thống nhất (Chỉ đường → Đã đi → Bỏ qua) và một kiểu nút chính (F5); thang chữ cho khối đầu; chip giờ trung tính (F15).
- **Rủi ro:** test `ui2.test.tsx` theo nhãn, không theo thứ tự → thấp.
- **Verify:** kiểm cả ba trạng thái "trước chuyến", "đang đi", "ngày đã xong".

### Phase 6 · Chi tiêu
- **File:**
  - `BudgetReport.tsx`: "Còn lại" là số chính; nút thêm cùng màu với FAB (F10).
  - `ExpensesView.tsx`: chip lọc cuộn ngang thay 3 `<select>` (F9). **Cùng state lọc**, chỉ đổi control; `aria-pressed` cho chip.
  - Ô icon danh mục ở mỗi dòng.
- **Rủi ro:** test `ui3.test.tsx` dùng `aria-label` "Lọc danh mục"… → đổi sang nhóm chip có `aria-label` tương đương, sửa test theo.
- **Verify:** lọc + "Xóa lọc", tổng theo ngày không đổi; 360 px không tràn ngang.

### Phase 7 · Đặt chỗ, Hành lý, hộp thoại, 404
- **File:**
  - `ChecklistView.tsx`: món đã tick đạt tương phản (F2), dùng thang chữ.
  - `BookingForm.tsx` + `PlaceField.tsx`: bỏ nhãn lặp (F12, thêm prop ẩn nhãn trong).
  - `ImportSteps.tsx`: cỡ chữ thanh bước.
  - `NotFound.tsx`: header + logo + nút về danh sách (F14).
- **Verify:** như trên, E2E đầy đủ.

---

## 5. Checklist kiểm mỗi PR

- [ ] `npm run check` (typecheck, lint, format, unit) và `npm run test:e2e` đều pass. Test đổi thì sửa, **không xóa**.
- [ ] `git diff --stat` không chạm `worker/`, `migrations/`, `src/lib/api.ts`, `package.json`.
- [ ] Không thêm `style=` viết tay; overlay mới dùng `Z.*`; không font web, không ảnh mới.
- [ ] Chụp 360 / 390 / 1280 cùng dữ liệu mẫu, đặt cạnh ảnh `before/`. Không tràn ngang, không chữ < 12 px.
- [ ] Tương phản: chữ ≥ 4.5:1, chữ lớn / icon / viền ô nhập ≥ 3:1 (script đo trong PR).
- [ ] Bàn phím: Tab qua mọi thao tác mới (menu ⋯, chip lọc), vòng focus thấy rõ, Esc đóng menu.
- [ ] Không truyền ý nghĩa chỉ bằng màu: màu ngày luôn kèm số; trạng thái luôn kèm icon/chữ.
- [ ] `prefers-reduced-motion`: mọi chuyển động mới tắt được.
- [ ] Màn đăng nhập không đổi ngoài token (đã làm ở #37).

---

## 6. Out of scope (đề xuất cho sau, không nằm trong phase plan)

- **Trạng thái đang tải:** khung xương (skeleton) cho bản đồ (khối xám trống 1–2 giây trên desktop) và danh sách khi đồng bộ lần đầu.
- **Khoảng cách / thời gian di chuyển** giữa các điểm (kiểu Wanderlog): cần dữ liệu tuyến đường. Đây là tính năng mới, mockup A **không** hiển thị.
- **Ảnh bìa kế hoạch thật:** quy tắc dự án cấm thêm ảnh (UI_UX_SPEC §3.1). Phương án B chỉ dùng hình vẽ bằng CSS.
- **Vuốt để Đã đi / Bỏ qua / Xóa trên thẻ:** thêm cử chỉ mới, cần thiết kế riêng cho trợ năng.
- **Chế độ tối.**
- **Đổi tên tab "Hành lý"** (vd "Chuẩn bị") cho định vị "kế hoạch": quyết định sản phẩm, đã ghi ROADMAP.
- **Hoàn tác cho xóa chi tiêu / xóa đặt chỗ** (hiện hỏi xác nhận), để thống nhất với xóa hoạt động.

---

_Tài liệu đi kèm:_
- `before/`: 25 ảnh hiện trạng.
- `mockups/A-hanh-trinh.html`, `B-buu-thiep.html`, `C-so-tay-toi-gian.html`, `tokens.html` cùng ảnh `.png`.
- `mockups/base.css`, `icons.js` (sinh từ lucide-react, ISC), `notes.js`.
- Mockup chỉ là tài liệu, không phải code app. Mở trực tiếp bằng trình duyệt.
