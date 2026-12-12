# Kế hoạch cải thiện UI/UX — Sổ Tay Kế Hoạch

> **Based on commit:** `3ca47956f91796822a61b27494edf69dc5772968` — _fix: travel palette "Biển & hoàng hôn" — sea, sunset, sand and palm (#39)_ — 2026-12-04 18:04 +0700.
> Ảnh, audit và số dòng đều lấy trên commit này. Nếu `main` đổi nhiều sau đó, cần soát lại.

> **Quyết định (04/12/2026):** chủ dự án chọn **phương án A** (mục 2). Kế hoạch thành **GĐ 8** trong ROADMAP, 7 đợt `phase-8: UI-N` → tag `v0.8` … `v0.8.6`; AI & Smart Import lùi thành GĐ 9. **UI-1 (Phase 1) đã làm** — xem cuối mục 4.

**Phạm vi:** chỉ lớp trình bày (màu, chữ, khoảng cách, bố cục, icon, kiểu thành phần, tương tác và chuyển động nhẹ). **Giữ nguyên 100% tính năng**: đăng nhập, CRUD kế hoạch, lịch trình, hoạt động, bản đồ, chi tiêu, nhập file, đặt chỗ, hành lý, đồng bộ offline. Không đổi route, API, schema D1 hay data model. Không thêm thư viện UI.

**Stack:**
- React 19 + Tailwind v4 (token trong `@theme` ở `src/index.css`, không có `tailwind.config`), `lucide-react` 1.77, font hệ thống.
- Quy tắc dự án:
  - không font web, không ảnh mới;
  - CSP không cho `style=` viết tay;
  - z-index lấy từ `src/lib/z.ts`.

## 0. Cách dùng skill `ui-ux-pro-max` trong bản review này

- **Đọc đủ 2 tài liệu quy tắc:**
  - `references/quick-reference.md`: 141 quy tắc, 10 nhóm theo thứ tự ưu tiên (trợ năng → chạm → hiệu năng → phong cách → bố cục → chữ/màu → chuyển động → form → điều hướng → biểu đồ);
  - `references/pro-rules.md`: danh sách kiểm tra trước khi giao (Pre-Delivery Checklist).
- **Tra có mục tiêu, mỗi truy vấn một ý:**
  - `--design-system "travel itinerary planner mobile"`;
  - `--domain product "travel itinerary planner"`;
  - `--domain color` (du lịch);
  - `--domain ux`: timeline, overflow menu, filter chips, empty state, loading, undo, dialog focus, map keyboard / map text alternative, bottom nav, card clickable;
  - `--domain chart`: budget progress, category breakdown.
- **Kết quả skill đã dùng:**
  - Sản phẩm "Road Trip Planner" gợi ý màu *"cam hoàng hôn + teal bản đồ + màu cho từng điểm dừng + màu đường trung tính"*. Khớp bảng màu hiện tại và ý "màu theo ngày" của phương án A.
  - Phong cách phụ **"Vibrant & Block-based"** khớp hướng khối màu phẳng đang dùng.
- **Gợi ý skill không theo:**
  - Phong cách chính **Aurora UI** (gradient lớn, chuyển động 8–12 giây): chủ dự án đã bỏ gradient "trông như AI" ở #38.
  - **Font Google** (Plus Jakarta Sans): dự án cấm font web.
  - **Icon Phosphor**: dự án chỉ dùng lucide.
  - **Hướng dẫn native** (44pt/48dp): app là web/PWA nên áp chuẩn web 24×24 CSS px (WCAG 2.2) làm mức tối thiểu, 44 px là mục tiêu cho nút chính trên điện thoại.

---

## 1. Audit hiện trạng

Chụp app thật bằng `npm run dev` + D1 local, tài khoản thử. Dữ liệu mẫu là 3 kế hoạch (đang đi / sắp tới / đã qua), nhập qua chính tính năng "Nhập file sao lưu". Kích thước: desktop 1280×800, điện thoại 390×844, **điện thoại nhỏ 360×640, màn ngang 844×390** (theo checklist của skill).

| Màn | Ảnh trong `before/` |
|---|---|
| Đăng nhập | [01-login-d](before/01-login-d.jpg) · [01-login-m](before/01-login-m.jpg) |
| Danh sách | [02-list-empty-d](before/02-list-empty-d.jpg) · [03-list-d](before/03-list-d.jpg) · [03-list-m](before/03-list-m.jpg) · [18-list-360](before/18-list-360.jpg) |
| Hôm nay | [04-today-d](before/04-today-d.jpg) · [04-today-m](before/04-today-m.jpg) · [19-today-360](before/19-today-360.jpg) · [22-today-landscape](before/22-today-landscape.jpg) |
| Lịch trình | [05-plan-d](before/05-plan-d.jpg) · [05-plan-m](before/05-plan-m.jpg) · [05b-plan-map-m](before/05b-plan-map-m.jpg) · [06-plan-table-d](before/06-plan-table-d.jpg) · [20-plan-360](before/20-plan-360.jpg) · [23-plan-landscape](before/23-plan-landscape.jpg) |
| Đặt chỗ | [07-bookings-d](before/07-bookings-d.jpg) · [07-bookings-m](before/07-bookings-m.jpg) |
| Chi tiêu | [08-expenses-d](before/08-expenses-d.jpg) · [08-expenses-m](before/08-expenses-m.jpg) · [09-expenses-report-d](before/09-expenses-report-d.jpg) · [21-expenses-360](before/21-expenses-360.jpg) |
| Hành lý | [10-checklist-d](before/10-checklist-d.jpg) · [10-checklist-m](before/10-checklist-m.jpg) |
| Hộp thoại / khác | [12-activity](before/12-dialog-activity-d.jpg) · [13-trip](before/13-dialog-trip-d.jpg) · [14-expense](before/14-dialog-expense-d.jpg) · [14b-booking](before/14b-dialog-booking-d.jpg) · [15-import](before/15-dialog-import-d.jpg) · [16-account-menu](before/16-account-menu-d.jpg) · [17-not-found](before/17-not-found-d.jpg) |

![Hiện trạng · Hôm nay trên điện thoại 390 px](before/04-today-m.jpg)

### Phát hiện (gắn mã quy tắc của skill)

Mức: **A** = trợ năng (bắt buộc đạt WCAG AA), **H** = cao, **M** = trung bình, **L** = thấp.

| # | Mức | Vấn đề | Quy tắc skill | Ảnh | Vị trí trong code |
|---|---|---|---|---|---|
| F1 | A | Chip loại hoạt động (chữ xanh trời trên nền 10%) ~2.6:1 | `color-contrast`, `color-accessible-pairs` | 05, 06 | `itinerary/categories.ts:9-14` |
| F2 | A | Món hành lý đã tick: `opacity-60` + `slate-500` + gạch ngang, hiệu dụng ~2.5:1 | `color-contrast` | 10 | `checklist/ChecklistView.tsx:274,299` |
| F3 | A | 26 chỗ chữ 9–11 px; nhãn thanh tab đáy 11 px; nhãn trục biểu đồ 9 px | `readable-font-size`, `font-scale` | mọi màn, 09 | `grep text-\[(9\|10\|11)px\]`; vd `TripPage.tsx:126`, `BudgetReport.tsx:315` |
| F4 | A | `text-slate-400` dùng **52 lần** cho chữ / icon (2.56:1); 15 chỗ là icon bấm được (cần ≥ 3:1); placeholder ô nhập cũng `slate-400` | `color-contrast`, *Icon Contrast* (pro-rules) | 05, 08, 10 | `grep text-slate-400` (vd `ExpensesView.tsx` sửa/xóa, `DayHeader.tsx:35`) |
| F5 | A | Marker bản đồ là `div` có sự kiện click: không `role`, không `tabIndex`, không nhãn → **không chọn được bằng bàn phím**; khung bản đồ không có nhãn vùng / tóm tắt chữ | `map-keyboard-no-drag`, `map-text-alternative` | 05-d, 05b | `map/maplibre.ts:44-52`, `map/TripMap.tsx:92-100` |
| F6 | A | Nút đổi tên ngày và nút xóa mẫu hành lý chỉ `p-1` quanh icon 14 px → **~22 px < 24 px** | `web-target-size`, `touch-target-size` | 05, 10 | `itinerary/DayHeader.tsx:35`, `checklist/ChecklistView.tsx:229` |
| F7 | H | Thẻ "Đang đi": chỉ nút "Xem lịch hôm nay" là link, còn thẻ "Sắp tới" thì cả thẻ là link → không nhất quán (đã xác nhận khi chạy E2E) | `consistency`, `cursor-pointer` | 03, 18 | `trips/TripsPage.tsx:272-297` |
| F8 | H | Hôm nay: thẻ "Tiếp theo" xếp **Chỉ đường · Đã đi · Bỏ qua**, thẻ danh sách lại **Đã đi · Bỏ qua · Chỉ đường**; 3 kiểu nút cạnh tranh nhau, không rõ một nút chính | `primary-action`, `consistency` | 04 | `today/TodayView.tsx:416-435` vs `548-566` |
| F9 | H | Thẻ hoạt động có 5 thao tác ngang hàng; trên điện thoại là **5 icon xám không nhãn** | `overflow-menu`, `icon-context`, `aria-labels` | 05-m, 20 | `itinerary/ActivityCard.tsx:57,263-300` |
| F10 | H | Không có thang chữ trong `@theme`: tiêu đề trang `text-2xl`, tiêu đề thẻ lúc `text-lg`, lúc `font-medium` → thứ bậc yếu | `font-scale`, `text-styles-system`, `weight-hierarchy` | 03, 05, 08 | `src/index.css` (`@theme` chỉ có màu) |
| F11 | M | 6 kiểu bo góc (68 `xl` / 58 `lg` / 21 `2xl` / 21 `md` / 19 trơn / `full`) và 9 độ rộng tối đa | `consistency`, `elevation-consistent`, `container-width` | mọi màn | `grep rounded-` / `max-w-` |
| F12 | M | Chi tiêu: 3 `<select>` xếp 2+1 (ô "Ngày" lẻ loi), khác kiểu chip/segmented ở chỗ khác | `consistency`, `chip-collection-reflow` | 08, 21 | `expenses/ExpensesView.tsx:70` |
| F13 | M | "Ghi chi tiêu" có **2 màu**: nút rộng xanh biển ở tab Chi tiêu, FAB vàng cát ở tab khác | `consistency`, `primary-action` | 08 vs 04 | `expenses/BudgetReport.tsx:138`, `components/ui.ts` (`FAB_*`) |
| F14 | M | Hộp thoại Ghi chi tiêu: danh mục đang chọn tô xanh biển, thanh toán đang chọn tô `slate-700` → 2 kiểu "đang chọn" | `state-clarity` | 14 | `expenses/ExpenseForm.tsx:135,155` |
| F15 | M | Hộp thoại Đặt chỗ: nhãn "Địa điểm (tuỳ chọn)" rồi ngay dưới lại "Địa điểm"; 5 nút loại `text-xs` chật | `input-labels`, `touch-density` | 14b | `bookings/BookingForm.tsx:200` + `itinerary/PlaceField.tsx:156` |
| F16 | M | Hàng ngày cuộn ngang **bị cắt ở mép** mà không có gợi ý còn nội dung | `horizontal-scroll`, `swipe-clarity` | 05-m, 20 | `itinerary/DayTabs.tsx:29` |
| F17 | M | Biểu đồ "Theo ngày": giá trị chỉ có trong `title` (**chỉ xem được khi rê chuột**), "vượt dự kiến" chỉ thể hiện bằng màu đỏ, nhãn 9 px | `tooltip-keyboard`, `color-not-only`, `direct-labeling` | 09 | `expenses/BudgetReport.tsx:292-318` |
| F18 | M | 360 px: nút **"Chỉ đường" rớt 2 dòng** trên thẻ "Tiếp theo" | `compact-label-overflow` | 19 | `today/TodayView.tsx:416` |
| F19 | M | Màn ngang 844×390: header + thanh tab + FAB chiếm ~60% chiều cao, FAB đè nội dung | `orientation-support`, `fixed-element-offset` | 22, 23 | `TripPage.tsx:101-139`, `components/ui.ts` `FAB_*` |
| F20 | L | Thoát / "Thoát và xóa dữ liệu" dùng `window.confirm` của trình duyệt, khác hẳn `ConfirmDialog` của app | `consistency`, `destructive-emphasis` | 16 | `components/AccountMenu.tsx:67,88` |
| F21 | L | Không có token chuyển động (thời lượng / easing); chỉ 1 chỗ `motion-reduce` | `motion-consistency`, `reduced-motion` | — | `grep transition\|animate-` |
| F22 | L | Trang 404 chỉ có một dòng chữ + link, không header / logo | `empty-states`, `persistent-nav` | 17 | `components/NotFound.tsx` |
| F23 | L | Chip giờ ở Hôm nay đổi màu theo loại hoạt động nhưng không có chú thích → dễ hiểu nhầm là trạng thái | `color-not-only` | 04 | `today/TodayView.tsx` (chip giờ) |
| F25 | A | Viền ô nhập / ô chọn / ô tick dùng `border-slate-300` (27 chỗ) chỉ **1.48:1** — dưới 3:1 cho ranh giới control | `color-contrast` (non-text, WCAG 1.4.11) | 01, 12–14 | `components/Dialog.tsx:126` (`inputCls`), `LoginPage.tsx:36`, `ExpensesView.tsx:17`… |
| F24 | L | Độ rộng nội dung desktop nhảy giữa các tab (`max-w-7xl` / `2xl` / `5xl`) | `container-width`, `navigation-consistency` | 04-d vs 05-d | `TripPage.tsx:139-161`, `TripsPage.tsx:111` |

### Màn đăng nhập (soát riêng sau khi chọn phương án A)

Bố cục, ảnh, logo kính, nhãn ô, tự điền / dán mật khẩu, nút hiện/ẩn, lỗi dưới ô, focus, trạng thái đang gửi — **đạt**. Còn 4 lỗi, chỉ là class, đều nằm trong UI-1:

| # | Vấn đề | Đo được | Quy tắc skill | Vị trí |
|---|---|---|---|---|
| L1 | Chữ tab không chọn ("Tạo tài khoản") `slate-400` | 2.56:1 | `color-contrast` | `LoginPage.tsx:313` |
| L2 | Icon trong ô, nút con mắt, gợi ý trong ô `slate-400` | 2.56:1 (icon cần 3:1) | *Icon Contrast* | `LoginPage.tsx:36,47,147` |
| L3 | Viền ô nhập `slate-300` (= F25) | 1.48:1 | `color-contrast` (non-text) | `LoginPage.tsx:36` |
| L4 | Số phiên bản 9–10 px (tương phản 8.4:1 vẫn ổn) | < 12 px | `readable-font-size` | `LoginPage.tsx:601,648` |

### Đối chiếu Pre-Delivery Checklist của skill (trạng thái hiện tại)

| Mục | Hiện trạng | Ghi chú |
|---|---|---|
| Không emoji làm icon; một bộ icon | ✅ | lucide khắp app |
| Token màu ngữ nghĩa, không hex rải rác | ⚠️ | còn `bg-[#…]` ở `categories.ts`; `line-color` của bản đồ viết cứng (có ghi chú) |
| Nhấn có phản hồi, không xô layout | ✅ / ⚠️ | phần lớn có `hover`/`active`; nhiều thẻ thiếu trạng thái `active` |
| Vùng chạm ≥ 24 px (web), 44 px cho nút chính | ❌ | F6 |
| Thứ tự focus = thứ tự nhìn; nhãn mô tả | ⚠️ | F5 (marker), F9 (icon không nhãn trên điện thoại) |
| Chữ ≥ 4.5:1, icon / viền control ≥ 3:1 | ❌ | F1, F2, F4, F25, L1–L3 |
| Không chỉ dùng màu để truyền nghĩa | ⚠️ | F17, F23 |
| Reduced-motion, chữ to vẫn không vỡ | ⚠️ | F21; F18 vỡ ngay ở 360 px |
| Safe area, nội dung không bị thanh cố định che | ✅ / ⚠️ | có `safe-area-inset`; màn ngang bị che (F19) |
| Form có nhãn, gợi ý, lỗi rõ; dialog giữ focus + Esc | ✅ / ⚠️ | `<dialog>` native giữ focus và Esc; F15 nhãn lặp |
| Đăng nhập cho dán / trình quản lý mật khẩu | ✅ | đã kiểm ở #37 |
| Kéo-thả có cách thay thế bằng bàn phím | ✅ | dnd-kit có KeyboardSensor; có "Chuyển ngày" trong form |
| Hoàn tác cho thao tác hay dùng | ✅ / ⚠️ | hoạt động: có; chi tiêu/đặt chỗ: hỏi xác nhận (xem mục 6) |
| Dark mode | — | app chưa có dark mode (mục 6) |

---

## 2. Ba hướng thiết kế

Cả ba đều làm được bằng Tailwind v4 + lucide-react hiện có, **không font web, không ảnh mới**. Mockup HTML độc lập trong [`mockups/`](mockups/): mở trực tiếp bằng trình duyệt, không cần mạng. Icon sinh từ chính `lucide-react` của dự án (`mockups/icons.js`). Mỗi hướng mockup 3 màn (danh sách, lịch trình một ngày, chi tiêu); số ①② trên hình được giải thích ngay dưới điện thoại.

### A · "Hành trình trên bản đồ" (Wanderlog / TripIt), **khuyên dùng**

- **Mood:** năng động, rõ thời gian, "đang trên đường".
- **Màu:** giữ "Biển & hoàng hôn" (#39), thêm **màu theo ngày** (skill: *stop markers*).
- **Chữ:** thang 5 cấp (mục 3).
- **Icon:** lucide, nét 2 px; hành động chính luôn kèm nhãn.
- **Bố cục:**
  - Lịch trình = **dòng thời gian**: cột giờ, đường ray, chấm số màu theo ngày; dải "5/5 điểm có tọa độ".
  - Thẻ hoạt động có **1 nút chính + menu ⋯** (`overflow-menu`: Sửa, Xóa, Google Maps, Chi phí, đủ như cũ).
  - Hàng ngày **làm mờ dần ở mép** để báo còn cuộn được (F16).
  - Chi tiêu: **"còn lại" là số chính**; lọc bằng **chip xuống dòng** (`chip-collection-reflow`, không cuộn ngang); 3 nhóm lọc giữ nguyên.
  - Cả thẻ "Đang đi" bấm được.

![Phương án A](mockups/A-hanh-trinh.png)

### B · "Bưu thiếp" (Airbnb / Google Trips)

- **Mood:** ấm, thư thả, "tạp chí du lịch".
- **Màu:** san hô thành màu chính, biển thành màu "lúc này".
- **Bố cục:**
  - Thẻ không viền, bóng mềm, bo 22 px, nút tròn.
  - **"Bìa" vẽ bằng CSS** (biển/núi) + **tem ngày** cho mỗi kế hoạch.
  - Tiêu đề 18–32 px, ô icon 52 px.
  - Báo cáo danh mục dạng ô lên đầu tab Chi tiêu.

![Phương án B](mockups/B-buu-thiep.png)

### C · "Sổ tay tối giản" (Notion / TripIt)

- **Mood:** trung tính, như sổ kẻ dòng.
- **Màu:** nền trắng/đá, chỉ màu biển cho thứ bấm được; FAB đen.
- **Bố cục:** danh sách dạng dòng có đường kẻ mảnh, thao tác dạng link chữ, chi tiêu dạng bảng số.

![Phương án C](mockups/C-so-tay-toi-gian.png)

### So sánh và khuyến nghị

| | A · Hành trình | B · Bưu thiếp | C · Tối giản |
|---|---|---|---|
| Hợp app du lịch (skill: Road Trip Planner) | **Cao**: thời gian + điểm dừng + bản đồ | Cao về cảm xúc, yếu về "tiếp theo gì" | Thấp: mất chất du lịch |
| Effort | Trung bình | **Cao**: đổi màu chính lần 3, bóng/bo mọi thứ | **Thấp** |
| Rủi ro | Thấp: giữ token màu, test theo nhãn | Cao: logo/icon/test màu đổi lại; thẻ to → ít nội dung ở 360 px | Thấp về code, nhưng "nhạt" |
| Một tay / màn nhỏ | Tốt: 1 nút chính to, ít icon trơ | Phải cuộn nhiều | Link chữ nhỏ, khó bấm (`touch-target-size`) |
| Trợ năng | Tốt | Tốt | Link 12–13 px sát ngưỡng |

**Khuyên dùng A**, vì:
1. Giữ bảng màu vừa chốt và khớp đúng gợi ý của skill cho "Road Trip Planner".
2. Xử lý trực tiếp các phát hiện nặng: F7–F10, F12, F13, F16.
3. Pattern dòng thời gian + màu ngày + bản đồ quen với người dùng app du lịch.
4. Chia được thành các PR nhỏ.

Mượn từ B hai chi tiết rẻ: ô icon theo loại ở dòng chi tiêu, tab ngày rõ ràng.

---

## 3. Token cho phương án A (Phase 1)

![Token phương án A](mockups/tokens.png)

**Màu:** giữ `@theme` hiện có (đã đo tương phản trong ảnh). Phase 1 chỉ bổ sung:

```css
@theme {
  /* thang chữ (skill: font-scale 12·14·16·20·28), 12 px là nhỏ nhất */
  --text-display: 1.75rem;  --text-display--line-height: 2.125rem;
  --text-title:   1.25rem;  --text-title--line-height:   1.75rem;
  --text-body:    1rem;     --text-body--line-height:    1.5rem;
  --text-small:   0.875rem; --text-small--line-height:   1.25rem;
  --text-caption: 0.75rem;  --text-caption--line-height: 1rem;
  /* bo góc: 4 mức thay 6 */
  --radius-chip: 0.5rem; --radius-btn: 0.75rem; --radius-card: 1rem;
  /* bóng (skill: elevation-consistent) */
  --shadow-card: 0 1px 2px rgb(28 25 23 / 0.06);
  --shadow-float: 0 8px 24px rgb(28 25 23 / 0.12);
  /* chuyển động (skill: motion-consistency, exit-faster-than-enter) */
  --ease-brand: cubic-bezier(0.2, 0.8, 0.2, 1);  /* utility ease-brand; không đặt tên
     --ease-out: sẽ ghi đè ease-out của Tailwind (review PR #47) */
  /* thời lượng: :root { --motion-fast: 120ms; --motion-base: 200ms; --motion-exit: 140ms }
     → dùng duration-(--motion-fast); Tailwind v4 không có namespace --duration-* */
  /* màu theo ngày (marker + số), luôn kèm số; chữ trắng 4.9–7.9:1.
     UI-4 sửa đổi (quyết định 1e): bỏ day-5 tím #6d28d9 — lặp sau 4, chỉ còn hue coastal */
  --color-day-1: #0e7490; --color-day-2: #c9402a; --color-day-3: #8a5f25;
  --color-day-4: #047857;
}
```

- **Xám cho chữ:** chữ phụ tối thiểu `slate-500` (4.76:1); `slate-400` chỉ dùng cho viền / trang trí (F4).
- **Chip loại hoạt động:** cặp nền `-50` / chữ `-700` (≥ 4.5:1) cho 6 loại (F1).
- **Chuyển động:** một quy tắc `@media (prefers-reduced-motion: reduce)` tắt `transition`/`animation` không thiết yếu (F21).
- **Độ rộng:** 3 mức là trang đọc `max-w-2xl`, danh sách `max-w-5xl`, lịch trình + bản đồ `max-w-7xl`.
- **Khoảng cách:** lưới 4 px. Lề trang 16, giữa thẻ 12, giữa khu 24.

---

## 4. Phase plan (mỗi phase = 1 PR `fix:`)

Mọi phase:
- không đụng `worker/`, `migrations/`, `src/lib/api.ts`, store / ops (trừ đổi class);
- giữ nguyên route;
- E2E (`e2e/`) phải pass. Selector đổi thì thêm `data-testid` hoặc sửa test, **không xóa test**.

### Phase 1 · Token + trợ năng nền — `phase-8: UI-1` → `v0.8` (ít thay đổi nhất, tác động lớn nhất)
- **Làm:**
  - token ở mục 3;
  - `text-[9–11px]` → `text-caption` (F3);
  - chữ / icon `slate-400` → `slate-500` (F4);
  - chip loại hoạt động (F1);
  - món hành lý đã tick (F2);
  - quy tắc reduced-motion chung (F21).
- **File:** `src/index.css`, `itinerary/categories.ts`, `checklist/ChecklistView.tsx`, khoảng 20 file đổi class (`grep`).
- **Rủi ro:** nhãn thanh tab 12 px có thể rớt dòng ở 360 px; test kiểm class (`polish.test.tsx`) cần cập nhật.
- **Kiểm:** `npm run check`; chụp 360 / 390 / 1280 / ngang so với `before/`; script đo tương phản mọi cặp chữ/nền thật.

### Phase 2 · Thành phần cơ bản + khung — `phase-8: UI-2` → `v0.8.1`
- **Làm:**
  - `components/ui.ts`: `BUTTON_CLS`, `CHIP_TONE`, `FAB_*`; thêm `CARD_CLS`, `INPUT_CLS`, `SEGMENT_*`.
  - Một kiểu "đang chọn" (F14).
  - Vùng chạm ≥ 24 px, nút chính ≥ 44 px (F6).
  - Gom `inputCls` lặp lại.
  - Khung gọn khi màn thấp (`@media (max-height: 480px)`: header / tab / FAB nhỏ lại, F19).
  - `ConfirmDialog` cho Thoát (F20); logic thoát giữ nguyên.
- **File:** `ui.ts`, `Button.tsx`, `Chip.tsx`, `Dialog.tsx`, `EmptyState.tsx`, `AccountMenu.tsx`, `TripPage.tsx` (khung), các form.
- **Rủi ro:** nhiều file nhưng chỉ đổi class; test `authUi` dùng `window.confirm` → sửa test theo `ConfirmDialog`.
- **Kiểm:** Tab bàn phím qua từng hộp thoại (focus thấy rõ, Esc đóng, focus quay về nút mở); màn ngang 844×390.

### Phase 3 · Lịch trình — `phase-8: UI-3` → `v0.8.2` (màn quan trọng nhất)
- **Làm:**
  - `ActivityCard.tsx`: dòng thời gian, 1 nút chính + menu ⋯ (F9); menu có `aria-expanded` và Esc đóng.
  - `DayTabs.tsx`: chấm màu ngày, mờ mép (F16).
  - `DayHeader.tsx`: nút đổi tên 24 px+.
  - `TripPage.tsx`: độ rộng (F24).
  - Bản đồ (F5): marker có `role="button"` + `tabIndex` + `aria-label` + Enter mở chi tiết; khung bản đồ là `role="region"` có nhãn + dòng tóm tắt; marker và đường lộ trình màu theo ngày (chỉ đổi class / `line-color`).
- **File:** `ActivityCard.tsx`, `SortableActivityCard.tsx`, `DayTabs.tsx`, `DayHeader.tsx`, `ActivityTable.tsx`, `TripPage.tsx`, `map/maplibre.ts`, `map/TripMap.tsx`, `index.css` (`.mk-*`), `lib/z.ts` (hằng số cho menu ⋯).
- **Ràng buộc:** mọi thao tác cũ tới được trong ≤ 2 chạm; kéo-thả + bàn phím giữ nguyên.
- **Rủi ro:** test tìm "Sửa" / "Chi phí" / `Xóa <tên>` theo nhãn → giữ `aria-label` y hệt; `dnd.test.ts`.
- **Kiểm:** kéo-thả, xóa + hoàn tác + focus, chọn marker bằng bàn phím; 360 / 390 / 1280.

### Phase 4 · Danh sách kế hoạch — `phase-8: UI-4` → `v0.8.3`
- **Làm:** cả thẻ "Đang đi" là link (F7, giữ nút ⋯ với `stopPropagation`), thanh tiến độ ngày, dải lộ trình, độ rộng.
- **File:** `trips/TripsPage.tsx`.
- **Kiểm:** E2E `home` / `login` / `trip-flow`; Tab qua thẻ.

### Phase 5 · Hôm nay — `phase-8: UI-5` → `v0.8.4`
- **Làm:** một thứ tự nút **Chỉ đường → Đã đi → Bỏ qua** và một nút chính (F8); nhãn nút không rớt dòng ở 360 px (F18: rút gọn khoảng đệm / icon trên dòng); chip giờ trung tính (F23).
- **File:** `today/TodayView.tsx`.
- **Kiểm:** 3 trạng thái "trước chuyến" / "đang đi" / "xong ngày"; `ui2.test.tsx` (theo nhãn).
- **Đã làm trước trong UI-4 revision (khỏi làm lại):** hero pha đang đi = amber `accent` (màu "lúc này"), nút **Đã đi** = aqua primary, thẻ "đã kết thúc" phẳng `brand-800`. UI-5 còn đúng F8, F18, F23.

**Kết quả UI-5 (đã chốt):**
- **F8 — một thứ tự + một nút chính**: cả thẻ Tiếp theo lẫn thẻ trong danh sách đều xếp **Chỉ đường → Đã đi → Bỏ qua**. Nút chính duy nhất = **Đã đi** (sage đặc, `flex-1` chiếm phần rộng nhất) vì đó là hành động lõi trong app, lặp lại cả ngày; **Chỉ đường** chỉ mở app bản đồ ngoài (rời khỏi app) nên hạ xuống outline `border-brand-600`/`text-brand-700`; **Bỏ qua** ghost trung tính nhất. Trước đó hai nút đặc aqua+sage cạnh tranh nhau và thứ tự hai nơi ngược nhau.
- **F18 — không rớt dòng 360 px**: `whitespace-nowrap` + padding `px-2.5` + `text-sm` cho hai nút phụ; Đã đi `flex-1` hấp thụ độ co giãn. Đo hình học bằng font/CSS thật của app trong hộp 300 px (worst-case của 360 px): Chỉ đường 111 · Đã đi 89 · Bỏ qua 84 — không nút nào tràn, hàng không vỡ.
- **F23 — chip giờ trung tính**: chip giờ trong thẻ danh sách đổi từ màu danh mục (không chú thích, dễ đọc nhầm thành trạng thái) sang `bg-slate-100`/`text-slate-600` cho mọi hoạt động — bản thân giờ là thông tin, màu không còn mang nghĩa. CategoryChip có tên+icon ở thẻ Tiếp theo giữ nguyên vì nó tự ghi nhãn.
- Kiểm: `ui2.test.tsx` thêm 4 test (thứ tự+hierarchy thẻ hero, nowrap, chip trung tính, đồng nhất thẻ danh sách) — 20/20 xanh.
- **Sửa lẽo sang UI-4 (review round 3+4, cùng PR)**: thanh tiến độ chuyến — sau khi thử hướng thanh liền mạch, chủ dự án chốt phương án cuối: **một đoạn mỗi ngày, tô theo mức hoàn thành THẬT của ngày đó** (done+skipped tính là đã xử lý): xử lý hết → teal đặc, một phần → fill teal theo %, chưa xử lý hoặc ngày tự do không hoạt động → nhạt; teal giữ một nghĩa duy nhất "đã xử lý" khắp thanh lẫn dải chấm, cùng một nguồn dữ liệu trạng thái, hết cảm giác mâu thuẫn giữa hai hàng. (Round 4 bổ sung: chủ dự án bỏ luôn ring amber quanh đoạn hôm nay — nhiễu thị giác, fill + chữ "Ngày N/M" đã đủ; và legend dải chấm về đúng 3 trạng thái đã đi/chưa đi/bỏ qua, không mục "Tiếp theo" riêng vì dòng chữ bên dưới đã nói.) Bản đầu (tô theo ngày quá khứ/hôm nay/tương lai) nói dối mức hoàn thành; bản thanh liền mất độ phân giải theo ngày. Chuyến dài (> 20 ngày) vẫn gap-px chống tràn 360 px. Cụm `+N` của dải chấm nới cách chấm kề (`mr/ml-2.5`). **Guard tick lệch (chủ dự án chốt):** tick done/bỏ qua khi còn hoạt động trước đó trong ngày chưa xử lý → hỏi 1 chạm (Đã đi hết / Bỏ qua hết / Chỉ cái này — vẫn cho lệch vì thực tế hay lệch lịch); áp cả thẻ Tiếp theo lẫn danh sách, undo khôi phục cả cụm. **FAB theo ngữ cảnh tab (chủ dự án chốt, thay quyết định "FAB mọi màn" của review 1.7 trong chuyến):** nút nổi theo hành động thêm chính của tab — Lịch trình: `+ Hoạt động` (mở đúng ActivityDialog chung, ngày đang xem), Chi tiêu: `+ Chi tiêu`; Hôm nay/Đặt chỗ/Hành lý không FAB vì hành động thêm đã inline sẵn. FAB ở danh sách chuyến (ngoài tab) giữ nguyên *(sau đó UI-6 thay toàn bộ bằng **speed dial** một nút `+` ở mọi tab trong chuyến và bỏ FAB ở danh sách chuyến — xem `docs/ui_ux_design.md` §2.2)*.

### Phase 6 · Chi tiêu — `phase-8: UI-6` → `v0.8.5`
- **Làm:**
  - ~~"Còn lại" là số chính~~ → **F13 sửa đổi (chủ dự án chốt sau khi soi hình 2 hướng): "Đã chi" giữ vai trò hero** (số lớn, đối chứng được với khoản đã ghi) + **"Còn lại Xđ" cỡ vừa ngay dưới hero** (brand-700 đậm — trả lời "còn được tiêu bao nhiêu" không phải lục ở legend nữa); vượt ngân sách thì hero chuyển đỏ + dòng phụ "Đã vượt Xđ" đỏ đậm — cảnh báo bằng chữ rõ nghĩa, không cần diễn giải số âm như hướng B thuần. Nút thêm cùng màu FAB giữ nguyên (đã aqua từ revision).
  - *Đã làm trước trong UI-4 revision (khỏi làm lại):* token `--color-cat-*`, thanh phân bổ nhiều đoạn + legend có số tiền, chip danh mục phân màu, nút thêm theo màu FAB. UI-6 còn trọng tâm F12 (chip lọc) và F17 (biểu đồ theo ngày có nhãn) + áp F13 sửa đổi vào code.
  - **Chip lọc xuống dòng** thay 3 `<select>`, **cùng state lọc**, chip có `aria-pressed` (F12).
  - **Để sau — cần chủ dự án chốt (review PR #51, finding "quick expense"):** từ khi FAB theo ngữ cảnh tab, Hôm nay/Đặt chỗ/Hành lý không còn nút ghi chi tiêu 1 chạm. "Ghi chi phí" trên thẻ Hôm nay luôn gắn vào một hoạt động, nên khoản chi không thuộc hoạt động nào (taxi, nước, ăn vặt) và ngày tự do/trước/sau chuyến phải chuyển sang tab Chi tiêu. Phương án khi làm: giữ thêm FAB `+ Chi tiêu` ở tab Hôm nay (main tab đó quay lại đệm đáy 9rem), hoặc một nút "Ghi chi tiêu" inline trên màn Hôm nay. Chưa sửa ở UI-5.
  - ~~**Cần kiểm trên iPhone thật (review PR #54, speed dial):** form mở trong `setTimeout(…, 0)` sau khi chuyển tab có thể không bật bàn phím iOS.~~ **Đã hết hiệu lực:** luồng in-place (flow B, xem mục speed dial bên dưới) mở form đồng bộ ngay trong `onSelect` của dial, không chuyển tab, không mở trễ — khoản kiểm này bỏ (review PR #54 vòng 6).
  - Ô icon danh mục.
  - Biểu đồ "Theo ngày": nhãn số trực tiếp + ký hiệu "vượt" ngoài màu đỏ, giá trị đọc được bằng bàn phím (F17).
- **File:** `BudgetReport.tsx`, `ExpensesView.tsx`.
- **Rủi ro:** `ui3.test.tsx` dùng nhãn "Lọc danh mục"… → nhóm chip có `aria-label` tương đương, sửa test theo.
- **Kiểm:** lọc + "Xóa lọc", tổng theo ngày không đổi; 360 px không tràn ngang.

### Phase 7 · Đặt chỗ, Hành lý, hộp thoại còn lại, 404 — `phase-8: UI-7` → `v0.8.6`
- **Làm:** bỏ nhãn lặp (F15, prop ẩn nhãn trong `PlaceField`), nút loại đặt chỗ đủ rộng, thanh bước của hộp nhập file, trang 404 có header + logo + nút về (F22).
- **File:** `BookingForm.tsx`, `PlaceField.tsx`, `ChecklistView.tsx`, `ImportSteps.tsx`, `NotFound.tsx`.
- **Kiểm:** như trên, E2E đầy đủ.

### Kết quả UI-7 (đã làm)

- **F15 — bỏ nhãn lặp:** `PlaceField` có prop `hideLabel`; BookingForm bật vì đã render nhãn riêng ('Địa chỉ khách sạn'/'Địa điểm' + '(tuỳ chọn)'). ActivityDialog giữ nguyên — nhãn built-in ở đó là nhãn DUY NHẤT (có test canh cả hai phía, kèm mutation test).
- **Nút loại đặt chỗ đủ rộng:** `grid-cols-5` `text-xs min-h-10` → `grid-cols-3 sm:grid-cols-5` `text-sm min-h-11` — trên điện thoại 2 hàng thoáng (~102 px/nút thay ~64 px), desktop vẫn một hàng.
- **Thanh bước nhập file:** viết lại thành stepper trực quan — vòng tròn 28 px nối bằng gạch, bước đã qua = fill brand-200 + ✓ (bấm quay lại được), đang ở = khối aqua sáng brand-400 + số đậm (đúng ngữ nghĩa 'đang chọn' toàn app), chưa tới = viền nhạt; trạng thái không chỉ nhờ màu (✓ vs số). Giữ nguyên contract aria (`aria-current="step"`, nút 'Quay lại bước X') và quyết định số thứ tự theo full-flow (dán text đi ①→③).
- **F22 — trang 404:** header brand slim giống phần còn lại của app (persistent-nav), logo 80 px, message làm heading, nút 'Về danh sách kế hoạch' kiểu primary thay link text trần (empty-states: message + action rõ).
- **Đổi tên tab 'Hành lý' → 'Chuẩn bị' (chủ dự án chốt, phạm vi toàn bộ chữ user-facing):** tab bar, speed dial '+ Chuẩn bị', toast 'vào danh sách chuẩn bị', mục ở Hôm nay, stat 'chuẩn bị x/y' ở danh sách chuyến, aria-label tiến độ, cảnh báo xóa tài khoản ('mẫu chuẩn bị'). Tên nội bộ (checklist, template) giữ nguyên; comment code không đụng.
- **Test:** `src/features/bookings/ui7.test.tsx` mới (6 test); test cũ cập nhật theo tên mới + cấu trúc stepper (sửa — không xóa).

### Bảng gán phát hiện → đợt

| Đợt | Phát hiện | Mục checklist chuyển ✅ |
|---|---|---|
| UI-1 | F1, F2, F3, F4, F21, F25, L1–L4 (+ token cho F10, F11) | tương phản chữ / icon / viền control; reduced-motion; token màu ngữ nghĩa |
| UI-2 | F6, F10, F11, F14, F19, F20 | vùng chạm; phản hồi khi nhấn; màn ngang không bị che |
| UI-3 | F5, F9, F16, F24 | bản đồ dùng được bằng bàn phím; nhãn cho icon |
| UI-4 | F7 | — |
| UI-5 | F8, F18, F23 | không chỉ dùng màu; không vỡ ở 360 px |
| UI-6 | F12, F13, F17 | biểu đồ có nhãn, không chỉ dùng màu |
| UI-7 | F15, F22 | form có nhãn rõ |

Sau 7 đợt, checklist chỉ còn **dark mode** và **hoàn tác khi xóa chi tiêu / đặt chỗ** — cả hai ở mục 6.

### Kết quả UI-1 (đã làm)

- `@theme`: thang chữ, bo góc, bóng, chuyển động, màu ngày; `--color-field: #808da1` (3.36:1 trên trắng, 3.18:1 trên giấy); `--color-slate-500: #5f6e82` — slate-500 gốc của Tailwind chỉ **4.498:1** trên nền giấy (trượt AA trong gang tấc), bản chỉnh ≥ 4.75:1 trên mọi nền sáng.
- 18 control đổi sang `border-field` (9 khung trang trí viền đứt giữ `slate-300`); 52 `text-slate-400` → `slate-500`; 26 chỗ 9–11 px → `text-caption`; chip loại `-50`/`-700` (4.88–6.92:1); món đã tick: nền `slate-50` + gạch ngang, bỏ `opacity-60`.
- `@media (prefers-reduced-motion: reduce)` chung.
- `src/lib/contrast.test.ts` đọc token thật trong `index.css` và canh các cặp màu — đã bắt được `field` đầu tiên (#8592a6) chỉ 2.98:1 trên nền giấy.
- Ở 360 px nhãn thanh tab đáy 12 px vẫn một dòng; không đổi bố cục.

### Kết quả UI-2 (đã làm)

- `components/ui.ts`: thêm `CARD_CLS`, `INPUT_CLS` (gom mọi `inputCls` lặp về một chỗ — 10 file migrate), `SEGMENT_TRACK/ITEM` + `PICKER_*`/`pickerCls()`; `BUTTON_CLS` bo góc `rounded-btn` + `max-lg:min-h-11` (nút hành động ≥ 44 px dưới `lg`); `FAB_*` co lại ở màn thấp.
- **F6:** nút đổi tên ngày, xóa mẫu hành lý, đóng toast, đóng InstallHint, 2 nút `p-0.5` của SyncStatus ≥ 24 px (`min-h/w-6`); nút chính ≥ 44 px trên cảm ứng qua `BTN_BASE`.
- **F10:** tiêu đề trang → `text-display` (TripsPage), tiêu đề dialog → `text-title` (Dialog.tsx — mọi hộp thoại), DayHeader/LoginPage theo thang.
- **F11:** bo góc token hóa trong phạm vi đợt (primitives, khung, form, import): control → `rounded-btn`, panel/card → `rounded-card`, tile nhỏ → `rounded-chip`; dialog gom về `sm`/`md` (import preview giữ `6xl` — bảng dữ liệu rộng, ngoại lệ có chủ đích); độ rộng trang để UI-3 (F24).
- **F14:** `pickerCls` — một kiểu "đang chọn" solid brand-600 cho picker chọn giá trị (danh mục/thanh toán/loại đặt chỗ); thanh toán bỏ `slate-700`. View-switcher giữ kiểu iOS qua component mới `components/Segmented.tsx` (track + thumb, `aria-pressed`) — DayHeader + TripPage migrate.
- **F19:** `@media (max-height: 480px)` — header h-14→h-10, tab đáy min-h-12→9, FAB h-14→h-10 và đáy main co 9rem→5.5rem; đo 844×390: không tràn ngang, FAB 40 px không đè tab bar.
- **F20:** cả 3 mục thoát ("Thoát" — mới có confirm, tone primary; "Thoát và xóa dữ liệu" — danger, cảnh báo số chuyến chưa đồng bộ; "Thoát trên các thiết bị khác" — primary) dùng `ConfirmDialog` — hết `window.confirm` trong app; `ConfirmDialog` có thêm prop `tone` (danger mặc định). Focus quay về nút tài khoản khi đóng.
- **Test:** `src/components/ui2.test.tsx` (9 test: vùng chạm, picker, 3 confirm thoát + focus, Segmented); `sessionControls.test.tsx` viết lại theo ConfirmDialog (không còn spy `window.confirm`); `e2e/login.spec.ts` bấm qua dialog xác nhận. 834 test vitest pass (test worker auth thỉnh thoảng timeout — đã ghi B1 trong ROADMAP, có sẵn trên main); E2E 7/7.
- **Chụp 360/390/1280/ngang 844×390:** không tràn ngang mọi viewport (`overflow-x = 0`).

### Kết quả UI-3 (đã làm)

**4 quyết định đã chốt (kèm lý do):**

- **1a) Một nút chính duy nhất trên thẻ hoạt động:** "Chỉ đường" khi hoạt động có địa điểm, "Sửa" khi không có; mọi thao tác còn lại (Sửa/Chi phí/Google Maps/Link/Xóa) trong menu ⋯. Lý do: thao tác lúc đang đi bằng điện thoại một tay — một hành động rõ ràng, không rủi ro bấm nhầm; desktop vẫn sửa nhanh qua bảng.
- **1b) Chấm số màu theo NGÀY** (`--color-day-1..5`, lặp sau 5 ngày bằng modulo — *UI-4 quyết định 1e sửa: còn 1..4, lặp sau 4*), dùng chung tab ngày / chấm thẻ / ActivityTable / marker + đường lộ trình bản đồ. Trạng thái KHÔNG chỉ bằng màu: đã đi = ✓ thay số; bỏ qua = chấm viền màu ngày trên nền trắng, số gạch ngang + chữ "Bỏ qua" (không làm mờ — số trắng trên nền mờ < 4.5:1); chưa đi = số. Không còn tô theo STATUS_BG cho chấm số.
- **1c) Độ rộng desktop (F24):** header + thanh tab + tab Lịch trình của TripPage `max-w-7xl`; các tab một cột (Hôm nay/Chi tiêu/Đặt chỗ/Hành lý) cùng `max-w-3xl` căn giữa; chuyển tab không làm header/nav đổi độ rộng. Mobile không đổi. *(TripsPage giữ `max-w-5xl` — header và lưới thẻ `lg:grid-cols-3` của nó đã thẳng mép nhau; ép max-w-3xl sẽ vỡ lưới 3 cột.)*
- **1d) Menu dùng chung = hook `useMenuKeyboard` + helper `menuItemCls(tone)`** trong ui.ts — KHÔNG làm component `<Menu>`: mỗi nơi giữ markup riêng (khác nhau về header, disabled state, vị trí), chỉ gom hành vi bàn phím. Lý do: ba menu (AccountMenu, CardMenu, menu ⋯ thẻ) có cấu trúc khác nhau đủ lớn để component chung hoá sinh prop phức tạp, trong khi phần dễ sai — điều hướng phím — là giống hệt nhau.

**Việc đã làm:**

- **Nợ UI-2 (2.0):** `src/lib/useMenuKeyboard.ts` — mở focus mục đầu *không disabled* (selector `:not(:disabled)`, sửa kẹt ở "Thoát" khi offline), ArrowUp/Down vòng qua + Home/End, Esc đóng + trả focus về trigger, click ngoài đóng, cleanup đầy đủ. Áp cho AccountMenu + CardMenu; dropdown AccountMenu `max-h-[calc(100dvh-4rem)] overflow-y-auto` (màn ngang thấp vẫn tới "Xóa tài khoản"); 4 nút CardMenu có `type="button"`. Bỏ `lg:min-h-10/11` ở BudgetReport/BookingsView — hai nút không căn với input nào nên desktop về đúng hợp đồng BTN_BASE (~36 px).
- **F9 — ActivityCard dòng thời gian** (theo mockup A): cột giờ tuyệt đối bên trái, đường ray dọc `.tl` nối các hoạt động, chấm số 28px màu ngày; một nút chính có nhãn chữ ("Chỉ đường" có `place` / "Sửa" khi không); menu ⋯ (`aria-haspopup="menu"`, `aria-expanded`, hook chung) chứa phần còn lại, không lặp nút chính; không `place` thì không hiện "Chỉ đường"/"Google Maps". Mọi thao tác cũ tới được trong ≤ 2 chạm; giữ nguyên aria-label cho test/E2E. Kéo-thả chỉ từ tay nắm 44×44 + KeyboardSensor giữ nguyên; menu đóng khi bắt đầu kéo/đổi ngày; z-index qua hằng mới `Z.activityMenu`. Xóa + hoàn tác: focus về ⋯ của thẻ kế (`data-menu-for`) hoặc "Xóa" của dòng kế ở dạng bảng (`data-delete-for`), rồi nút thêm (`data-add-activity`). ActivityTable nhận `dayIndex` bắt buộc, cột số cùng quy tắc 1b.
- **F16 — DayTabs:** mép mờ bằng mask utility Tailwind 4.3 CHỈ khi còn nội dung cuộn phía đó (theo scrollLeft/scrollWidth, cập nhật khi cuộn/resize, ResizeObserver dọn khi unmount); chấm màu ngày trên mỗi tab; roving tabindex + ArrowLeft/Right/Home/End theo mẫu ARIA tabs; tab đang chọn cuộn vào tầm nhìn; kéo-thả sang tab khác vẫn chạy.
- **F5 — bản đồ:** markerElement (không 'pick') có `role="button"`, `tabIndex=0`, `aria-label` ("Điểm N: tên, trạng thái"), Enter/Space chọn như click; `.mk-wrap:focus-visible` ring trong index.css; listener dọn khi marker.remove(). Thứ tự Tab theo thứ tự hoạt động. Khung bản đồ `role="region"` + `aria-label` + tóm tắt chữ. Màu theo ngày: `.mk-day-1..5` trong index.css dùng `var(--color-day-N)` (không style inline — CSP); `DAY_COLORS` trong `src/features/itinerary/dayColors.ts` cho `line-color` của MapLibre (không đọc được CSS var), test đọc index.css đảm bảo khớp từng màu (cách của contrast.test.ts); trạng thái marker bằng ✓ / viền + gạch (`.mk-skipped`), không chỉ màu; điểm bỏ qua vẫn có marker nhưng không nằm trên đường lộ trình. Không đổi logic dựng bản đồ/vietnamStyle/popup.
- **F24 — độ rộng:** TripPage header/nav/Lịch trình `max-w-7xl`; Hôm nay/Chi tiêu/Đặt chỗ/Hành lý `max-w-2xl`→`max-w-3xl` căn giữa; không tab nào làm header đổi độ rộng (đo 1280: width không đổi khi chuyển tab). Mobile giữ nguyên.
- **Test:** `src/features/itinerary/itineraryUi3.test.tsx` mới (27 test sau 3 vòng review; menu hook trên 3 menu, nút chính/menu ⋯ đúng nhãn không trùng, chấm ngày modulo 5 — ngày 6 về màu ngày 1, ✓/"Bỏ qua" không chỉ màu, DayTabs phím + roving tabindex, marker attrs + Enter chọn + class ngày, DAY_COLORS khớp index.css, độ rộng khung). polish.test.tsx/ui2.test.tsx/today cập nhật theo vai trò menuitem mới (sửa — không xóa). Mutation test: phá modulo `% 5`→`% 4` trong `dayBgCls` → test đỏ đúng, revert.
- **Chụp 360/390/1280/ngang 844×390/1366×450** (dữ liệu 8 ngày, 6 hoạt động): không tràn ngang mọi khung (overflow-x = 0), menu ⋯ không bị cắt, header width không đổi khi chuyển tab ở 1280.

### Kết quả UI-4 (đã làm)

**Quyết định đã chốt (kèm lý do):**

- **1a) Cả thẻ "Đang đi" là MỘT link** tới kế hoạch (giống thẻ Sắp tới/Đã qua): "Xem lịch hôm nay →" chỉ còn là `<span>` trông như nút bên trong link — không lồng phần tử tương tác. Link có `aria-label` ngắn (`<tên> — ngày N trên M`) thay vì đọc cả đống chữ trong thẻ; nút ⋯ (CardMenu) nằm NGOÀI `<a>` như TripCard — bấm ⋯ không điều hướng. Lý do: một điểm chạm lớn cho hành động chiếm 95% (mở kế hoạch), đúng pattern card-link phổ biến và không vi phạm HTML (a trong a).
- **1b) Thanh tiến độ ngày = các thanh `flex-1`**: ngày qua đặc / hôm nay đặc + ring / ngày tới rỗng viền — khác HÌNH DẠNG không chỉ màu; `role="img"` + aria-label "Ngày N trên M". Chọn nén flex-1 thay vì giới hạn "+N": mọi thanh tự chia độ rộng thẻ nên 4 ngày hay 60 ngày đều vừa đúng một hàng — không cần logic cửa sổ, không tràn ngang theo cấu trúc, không mất thông tin ngày nào. Trình đọc màn hình đọc nhãn thay vì 60 thanh vô nghĩa.
- **1c) Dải lộ trình hôm nay — NGÔN NGỮ TRẠNG THÁI, đúng mockup gốc (sửa đổi 1e)**: đã đi = teal đặc + ✓ trắng, tiếp theo = amber đặc + ring — *revision đổi tomato → amber theo palette Aqua Splash* — (nhấn ấm duy nhất, không chỉ màu), chưa tới = xám nhạt `slate-200` + số đậm `slate-600` (bản a11y của chữ-trắng-trên-xám trong mockup vốn chỉ ~1.6:1), bỏ qua = đĩa trắng viền xám + số gạch. Dải cùng "thứ tiếng" với thanh tiến độ ngày phía trên (teal = quá khứ, amber = hiện tại, nhạt = tương lai). Không theo màu ngày vì trong một thẻ mọi chấm cùng một ngày — màu ngày ở đây không mang thông tin, chỉ tạo khối màu nhiễu (và điểm Tiếp theo tomato chìm hẳn vào ngày 2 đỏ nâu). Quá 9 chấm: cửa sổ 9 chấm neo ngay trước điểm "Tiếp theo" + chip "+N" (prefix cố định sẽ chôn điểm quan trọng nhất vào ngày dày hoạt động). Ngày trống không hiện dải. Dải `aria-hidden` vì dòng "Tiếp theo …" đã nói bằng chữ.

**UI-4 revision · Palette Aqua Splash (chủ dự án chốt từ mockup docs/ui-ux-plan/mockup-aqua/, sau khi soi 4 màn):** toàn app chuyển tông — nút chính/FAB/ngày đang chọn = aqua sáng `#85CED1` với chữ mực `#0F3D42` (6.65:1, không bao giờ chữ trắng vì chỉ đạt ~1.9:1), hover `#6BBEC2`; link/brand-text trên nền sáng `#176B70` hover `#115256`; canvas lạnh `#F4F9F9` thay cát kem; màu "lúc này" tomato-đỏ → amber (hero Hôm nay, CTA Xem lịch hôm nay, thanh/chấm hôm nay — accent-400 + mực accent-950 8.26:1); tomato chỉ còn dải trang trí tomato-300 trên thẻ. Logo giữ nguyên hình, ô nền đổi gradient `#85CED1→#5FB7BC`. Test contrast canh các cặp mới trong contrast.test.ts.
- **1d) TripsPage giữ `max-w-5xl`** (chốt từ UI-3): lưới thẻ `lg:grid-cols-3` cần độ rộng, header và lưới đã thẳng mép nhau.

- **1e) Sửa đổi màu toàn cục (chốt khi review ảnh chụp UI-4 — thay một phần quyết định màu ngày của UI-1/UI-3)**: khung danh sách ban đầu có 7–8 hue trong một màn (teal + tím + tomato + cát + xanh lá…) — nhiễu. Hai thay đổi:
  - *Dải lộ trình trong thẻ Đang đi chuyển trung tính* (xem 1c): dải là trang trí (`aria-hidden`) nhưng chiếm vùng màu lớn nhất khung; màu ngày ở đây không mang thông tin gì thêm vì ngày hôm nay là cố định — khác tab ngày/chấm thẻ/bản đồ nơi màu ngày thật sự nhóm các hoạt động cùng ngày.
  - *Hệ màu ngày còn 4 thay vì 5* (`--color-day-1..4`, mod 4): tím `#6d28d9` là hue duy nhất ngoài palette "Biển & hoàng hôn". Màu lặp nhanh hơn (ngày 1 ≡ ngày 5) nhưng không mất thông tin vì mọi chấm/marker luôn kèm số thứ tự; 4 hue coastal đủ phân biệt và dịu hơn hẳn.
  - *Re-hue brand sang aqua (Pantone Aqua Splash)*: thang brand cyan `#0e7490`… → aqua-teal `#1e7d82`… (brand-300 `#85d1d4` ≈ Aqua Splash thật, chỉ dùng cho nền nhẹ vì chữ trắng trên nó ~1.9:1); day-1 theo brand mới. Độ sáng từng bậc giữ tương đương cyan nên mọi cặp tương phản đang đạt vẫn đạt (contrast.test.ts canh).
- **1f) Thẻ ngân sách trắng + màu danh mục (chốt từ mockup ảnh chụp, phạm vi vượt TripsPage — đụng đất UI-6):** thẻ tổng chi chuyển từ khối brand đậm sang **thẻ trắng viền mảnh** — nhãn caps "ĐÃ CHI / NGÂN SÁCH", số hero đen `/ ngân sách`, thanh phân bổ **nhiều đoạn theo danh mục** trên track aqua nhạt `brand-100`, legend chấm màu + tên + số tiền, "còn X" brand-700 (vượt → đỏ). Thêm 12 token `--color-cat-*` (base đậm cho chữ/icon + fill tươi cho thanh) cho danh mục chi tiêu: đỏ-hồng tươi Ăn uống `#F0617A`, aqua Vé `#3FC1C9`, amber Di chuyển `#EBAE45`, xanh mint Lưu trú `#3DBE8B`, xám Mua sắm/Khác — **xóa màu tím** khỏi chip danh mục. Họ màu gốc giữ nguyên chỉ tươi sáng hơn (chốt của chủ dự án: "đỏ → đỏ hồng tươi"). Chip danh mục trong danh sách chi + thanh "Theo danh mục" dùng chung token.
- **1g) Tinh chỉnh trên localhost thật (chốt):** (i) rãnh hai bên trang `px-4` → **`px-3`** ở TripsPage + khung TripPage — trên 390 px nội dung rộng thêm 8 px; các trang còn lại chuẩn hóa khi tới phase của nó (bài học: thanh sticky Hành lý `-mx-4` đã phải sửa thành `-mx-3` — mọi negative-margin ăn theo gutter phải kiểm lại khi đổi gutter); (ii) thẻ "đã kết thúc" trong Hôm nay: gradient slate (vi phạm cấm gradient tối) → **phẳng `brand-800`** chữ trắng, cột số Đã đi sage-300 / Chưa đi accent-300; (iii) dải lộ trình: "bỏ qua" thêm **viền nét đứt** để tách hẳn "chưa tới" (trước đọc gần như nhau); (iv) thêm **dòng tóm tắt chữ** dưới dải — `Đã đi N · Chưa đi N · Bỏ qua N` đếm trên toàn bộ hoạt động của ngày, kèm chấm màu mini đúng trạng thái (kiêm chú thích + accessible text) — vì tick lộn thứ tự là hợp lệ, không có con số thì dải "xào trộn" đọc như lỗi.

**Việc đã làm:**

- `TripsPage.tsx`: OngoingCard viết lại theo mockup A — tiêu đề + chevron, "Ngày N/M · khoảng ngày", `DayDots` (thanh tiến độ), `TodayStrip` (dải lộ trình, cửa sổ `STRIP_WINDOW = 9`), dòng "Tiếp theo", hàng "Xem lịch hôm nay" (span giả nút, tomato-600 theo mockup `var(--now)`, group-hover đậm hơn) + "Đã chi". Logic "Tiếp theo"/"Đã chi" giữ nguyên. Focus ring `focus-visible:ring-brand-600` bao trọn thẻ (brand-600 trên trắng 5.36:1 ≥ 3:1); TripCard thêm cùng ring cho nhất quán — Tab qua thẻ = 1 điểm dừng link + 1 cho ⋯.
- Test `src/features/trips/tripsUi4.test.tsx` (12 test): một link duy nhất không lồng tương tác, ⋯ ngoài link, thứ tự focus link → ⋯, số thanh = số ngày (30 ngày đều flex-1), ✓/viền/ring trên dải, cửa sổ "+N", ngày trống không dải, ngày 6 về màu ngày 1, menu Esc trả focus. `ui1.test.tsx` cập nhật theo cấu trúc mới (sửa — không xóa).
- **Bài học mutation test**: lần đầu seed 5 done + 10 planned — điểm "Tiếp theo" vẫn lọt prefix cố định nên test KHÔNG đỏ khi phá. Sửa seed thành 9 done + 6 planned (điểm Tiếp theo ngoài prefix) → mutant `start = 0` đỏ đúng. Đây là minh chứng quy trình thử phá bắt được test yếu.
- **Sửa sau 3 vòng review (PR #49):**
  - Menu dùng chung: Tab ra ngoài thì đóng (`focusout`); mở menu focus mục đầu với `preventScroll`; ↑ khi focus đang ở nút ⋯ tới mục **cuối**; Space mở được mục dạng link (Google Maps, Link). `menuOpensUp()` + `MENU_ROOM` dùng chung: menu ⋯ thẻ hoạt động và thẻ kế hoạch tự mở **ngược lên** khi gần mép dưới, có `max-h` + cuộn; cả 3 menu có tên (`aria-label`).
  - Bản đồ: dời địa điểm thì marker vẽ lại đúng chỗ (`dataKey` stringify cả cấu trúc); đường lộ trình tạo với màu ngày hiện tại (style tải muộn); chú giải = màu ngày + ✓ + viền "Bỏ qua" (bỏ `STATUS_BG`); ngày toàn điểm "bỏ qua" vẫn hiện bản đồ + chú giải; nhãn vùng cùng số với nút bản đồ, thêm ", N điểm bỏ qua".
  - Thẻ: chỉ có giờ kết thúc hiện "–10:00"; DayTabs đo lại mép mờ khi thêm/bớt ngày và khi một tab đổi độ rộng; Home/End/mũi tên về đúng ngày đang xem không bỏ chọn hoạt động.
  - Đã thử trên Chrome thật: bấm chuột vào marker đang có viền focus bàn phím vẫn chọn được (finding vòng 2 không tái hiện); chạm thật vào ⋯ của thẻ cuối ở 390×844 mở menu, không cuộn trang.
  - Mỗi bản sửa có test, đã thử trả lại code lỗi cũ → test đỏ. `npm run check` 879 test, `npm run build`, E2E 7/7 xanh.

---

## 5. Checklist kiểm mỗi PR (rút từ Pre-Delivery Checklist của skill)

- [ ] `npm run check` và `npm run test:e2e` đều pass. Test đổi thì sửa, **không xóa**.
- [ ] `git diff --stat` không chạm `worker/`, `migrations/`, `src/lib/api.ts`, `package.json`.
- [ ] Không thêm `style=` viết tay; overlay mới dùng `Z.*`; không font web, không ảnh mới.
- [ ] Ảnh 360 / 390 / 1280 / ngang 844×390 với cùng dữ liệu mẫu, đặt cạnh `before/`. Không tràn ngang, không chữ < 12 px, nhãn nút không rớt dòng.
- [ ] Tương phản: chữ ≥ 4.5:1, icon / viền ô nhập / focus ring ≥ 3:1 (script đo kèm PR).
- [ ] Bàn phím: Tab qua mọi thao tác mới (menu ⋯, chip, marker); focus thấy rõ, không bị thanh cố định che; Esc đóng; focus quay về nút mở.
- [ ] Không chỉ dùng màu: màu ngày kèm số; trạng thái kèm icon / chữ; biểu đồ có nhãn.
- [ ] `prefers-reduced-motion`: chuyển động mới tắt được, không chặn thao tác.
- [ ] Vùng chạm ≥ 24 px (nút chính trên điện thoại ≥ 44 px), cách nhau ≥ 8 px.

---

## 6. Out of scope (đề xuất cho sau, không nằm trong phase plan)

- **Trạng thái đang tải:** khung xương cho bản đồ (khối xám 1–2 giây trên desktop, [05-plan-d](before/05-plan-d.jpg)) và danh sách khi đồng bộ lần đầu (skill: `progressive-loading`, `loading-chart`).
- **Hoàn tác khi xóa chi tiêu / đặt chỗ** thay cho hỏi xác nhận (skill: *Undo for Reversible Actions*), để thống nhất với xóa hoạt động.
- **Khoảng cách / thời gian di chuyển** giữa các điểm (kiểu Wanderlog): cần dữ liệu tuyến đường. Mockup A **không** hiển thị.
- **Ảnh bìa kế hoạch thật:** quy tắc dự án cấm thêm ảnh (ui_ux_design §3.1). B chỉ dùng hình vẽ bằng CSS.
- **Vuốt để Đã đi / Bỏ qua / Xóa:** cử chỉ mới, cần thiết kế trợ năng riêng (`gesture-alternative`).
- **Chế độ tối:** skill yêu cầu thiết kế và đo riêng (`dark-mode-pairing`).
- **Danh sách điểm dạng bảng kèm bản đồ trên điện thoại** (`map-text-alternative` đầy đủ): hiện danh sách thẻ đã là văn bản thay thế; phần bổ sung này cần thiết kế riêng.
- **Đổi tên tab "Hành lý"** (vd "Chuẩn bị"): quyết định sản phẩm, đã ghi ROADMAP.

---

_Tài liệu đi kèm:_
- `before/`: 31 ảnh hiện trạng (1280 / 390 / 360 / ngang).
- `mockups/A-hanh-trinh.html`, `B-buu-thiep.html`, `C-so-tay-toi-gian.html`, `tokens.html` cùng ảnh `.png`.
- `mockups/base.css`, `icons.js` (sinh từ lucide-react, ISC), `notes.js`.
- Mockup chỉ là tài liệu, không phải code app. Mở trực tiếp bằng trình duyệt.

### Kết quả UI-6 (đã làm)

- **F13 hòa giải áp vào code:** "Đã chi" giữ hero `text-3xl`; **"Còn lại Xđ"** chuyển từ chú thích cuối legend lên **dòng cỡ vừa (`text-lg` semibold brand-700) ngay dưới hero**; vượt ngân sách → hero chuyển `text-red-600` + dòng phụ đọc **"Đã vượt Xđ"** `text-red-700` (bỏ dòng cảnh báo riêng "Đã vượt ngân sách X!" vì trùng nghĩa). `data-testid="budget-left"` giữ nguyên trên dòng mới.
- **F12 — chip lọc xuống dòng thay 3 `<select>`:** 3 nhóm `role="group"` (Danh mục / Thanh toán / Ngày) có nhãn dẫn đầu kiêm `aria-labelledby` (đúng tên nhãn select cũ), chip hình pill `flex-wrap` — **không cuộn ngang, không clip** (chip-collection-reflow); `aria-pressed`, bấm lại chip đang chọn để gỡ lọc; "Xóa lọc" giữ nguyên. Nhóm Ngày chỉ hiện khi có ≥ 2 ngày chi. Active = một ngôn ngữ brand đặc của app (`bg-brand-400`/`text-brand-900` ≈ 7.9:1), idle `bg-brand-50`/`text-brand-800` — pill phân biệt với nút picker form (rounded-btn) để không đọc nhầm là ô form.
- **F17 — biểu đồ "Theo ngày":** nhãn số thực tế **trực tiếp trên cột** (`formatVndShort` — hết hover-only); ngày vượt dự kiến = **sọc chéo trắng trên nền đỏ** (`.bar-stripes`) + nhãn đỏ đậm — không còn chỉ màu đỏ; toàn bộ chuỗi có bản chữ `sr-only` (`day-chart-text`: "dự kiến X, thực tế Y — vượt dự kiến") nên bàn phím/screen reader đọc đủ không cần chuột; chart trang trí `aria-hidden`.
- **Ô icon danh mục:** đầu mỗi hàng khoản chi — vuông tint `--color-cat-*` + icon lucide (mockup aqua), thay cả hai chip chữ responsive (chip `sm:inline` lẫn chip nhỏ dòng phụ) — xóa luôn bài toán co giãn B19; danh mục vẫn xuất hiện **bằng chữ** trong meta khi tiêu đề là ghi chú ("Ăn uống · Tiền mặt"), hàng không ghi chú vẫn nói tên danh mục đúng một lần.
- **Bỏ nút inline "Ghi chi tiêu" dưới thẻ ngân sách (chủ dự án chốt):** trùng FAB `+ Chi tiêu` — nút inline vốn tồn tại chỉ vì FAB từng ẩn ở tab này; empty state giữ nút riêng trong hộp "Chưa có khoản chi nào".
- **Kiểm chứng:** `ui3.test.tsx` 20/20 — test mới: F12 nhóm chip/aria-pressed/toggle-off/Xóa lọc, chip wrap không overflow-x, F13 vị trí+cỡ dòng Còn lại, F17 nhãn trực tiếp/sọc/sr-only, hàng không-nút-inline + empty state giữ nút. Ảnh chụp localhost 390 px: thẻ F13, 3 nhóm chip, ô icon, chart sọc đỏ ngày vượt.

### Speed Dial thống nhất (chủ dự án chốt qua mockup — thay FAB theo tab của UI-5)

- **Màn "Kế hoạch của tôi" bỏ hẳn nút nổi:** trang danh sách chỉ quản lý kế hoạch — hành động chính đã là `+ Kế hoạch mới` đầu trang; `ExpenseFab` xóa khỏi code.
- **Một nút `+` tròn Aqua Splash (`bg-brand-400`/`text-brand-900`) ở mọi tab chi tiết kế hoạch**, mở speed dial 4 mục: `+ Hoạt động` / `+ Chi tiêu` / `+ Đặt chỗ` / `+ Hành lý` — kể cả quick-expense trên Hôm nay/Đặt chỗ/Hành lý (khép luôn khoản treo của UI-5). Mỗi mục mở form **ngay trên tab đang đứng** (flow B — thay cơ chế "chuyển tab rồi tiêu thụ intent" của vòng 1, xem mục bên dưới): Hoạt động (mặc định ngày đang xem khi ở Lịch trình, ngoài ra hôm nay/ngày 1) / Chi tiêu / Đặt chỗ / Hành lý; lưu xong ở yên tại chỗ, toast có "Xem" + "Hoàn tác".
- **Màu tiết chế theo mockup đã duyệt (ui-ux-pro-max: tránh cầu vồng tô đặc):** chỉ nút `+` chính mang màu đặc; vòng tròn mục = tint nhạt đặc + icon đậm cùng tông theo đúng công thức chip danh mục của app (`.dial-activity/-expense/-booking/-item` trong index.css — hue lấy từ họ token cat/sage sẵn có); nhãn pill trắng trung tính mang nghĩa chính.
- **Tương tác:** scrim teal (`Z.fabScrim` mới trong z.ts), Escape/bấm scrim đóng, `+` xoay 45° thành ×, stagger fade-rise (tắt dưới reduced-motion), `aria-expanded` + role menu/menuitem, focus vào mục đầu khi mở; **focus chỉ trả về nút `+` khi hủy** — chọn mục thì focus theo hành động (ô nhập Hành lý / dialog), không cướp lại. Cả hàng nhãn+vòng là một vùng chạm.
- **Vị trí:** cùng toạ độ FAB cũ (pb công thức 9rem giữ nguyên, giờ đồng nhất mọi tab); tab Hành lý nâng lên trên thanh thêm dính đáy; ẩn khi có xung đột sync như trước. `FAB_CLS`/`FAB_LOOK`/`FAB_FREE_CLS` trong ui.ts bị xóa (dead) — test công thức clearance giờ đo DOM thật của dial.
- **Kiểm chứng:** `itineraryUi3.test.tsx` — 6 test speed dial (một dial mọi tab, 4 mục đúng thứ tự, từng mục vào đúng flow + đúng tab, Escape/scrim đóng); `ui2.test.tsx` padding đồng nhất + công thức clearance đo từ DOM render; `today/ui2.test.tsx` hợp đồng nút inline cập nhật.

### Flow B — form tại chỗ, toast "Xem" (chủ dự án chốt qua mockup `speeddial-inplace.html`)

- **Chọn mục speed dial KHÔNG nhảy tab nữa:** form mở ngay trên tab đang đứng — nhất quán với `+ Chi tiêu` vốn đã thế. Hủy/đóng form = không đi đâu cả. Cơ chế "intent flag + tab consume" (vòng 1) bị xóa hoàn toàn khỏi Itinerary/BookingsView/ChecklistView.
- **Sau khi Lưu: ở nguyên tab + toast** `Đã thêm …` với **hai hành động `Xem` · `Hoàn tác`** — Xem mới nhảy sang tab đích (quyền quyết định của người dùng), Hoàn tác xóa món vừa thêm (id capture qua synchronous updater — pattern sẵn có của ExpenseForm). Thêm khi đã đứng sẵn tab đích → toast chỉ có Hoàn tác (món đã thấy ngay, Xem thừa).
- **`+ Hành lý` có dialog riêng mới** (`ChecklistItemDialog` — tên món + nhóm với datalist nhóm hiện có): hành lý vốn chỉ có thanh nhập dính đáy trong tab, không với tới được từ tab khác.
- **`+ Hoạt động` mặc định ngày hôm nay** (trong chuyến) hoặc ngày 1 — đổi được ngay bằng ô chọn ngày sẵn có trong ActivityDialog.
- **Chốt chặn đầy danh sách ở dial:** bookings/checklist chạm trần → toast giải thích ngay, không mở form chết.
- **Toast system mở rộng:** `showToast(message, undo?, action?)` — action tùy chọn render trước Hoàn tác, backward-compatible với mọi caller cũ.
- **"Xem" luôn hiện — kể cả khi đã ở đúng tab (chủ dự án chốt, review round 4):** ở đúng tab không đồng nghĩa thấy được món (lịch trình nhiều ngày, danh sách dài), và toast lúc-có-lúc-không làm người dùng tưởng lỗi. Nghĩa của Xem nâng từ "nhảy sang tab" thành **"chỉ cho tôi thấy món vừa thêm"**: nhảy tab nếu cần (kèm nhảy đúng NGÀY cho hoạt động), rồi cuộn tới đúng dòng + highlight một nhịp (`reveal-flash` — tint brand-100 ~1.8s; reduced-motion nhận vòng ring tĩnh không animation, đúng skill). Cơ chế: `data-reveal-id` trên dòng chi tiêu/đặt chỗ/hành lý (hoạt động dùng sẵn `card-/row-` id), một effect tập trung ở TripPage thử ngay rồi poll 50ms cho tab chưa mount kịp.

- **Auto-reveal ngay sau save (review round 5):** đang ở đúng tab thì món mới tự cuộn + flash luôn, không cần bấm Xem. Auto KHÔNG BAO GIỜ cướp điều hướng: thêm hoạt động cho ngày khác trong khi xem ngày này thì không nhảy ngày — Xem vẫn là đường đi chủ động. Thanh nhập hành lý docked cố tình KHÔNG auto-reveal: nhập liên tiếp nhiều món mà cuộn giật là phá flow.
- **Nút inline "Ghi chi tiêu" cuối danh sách (owner chốt):** pattern giống nút `+ Thêm hoạt động` cuối ngày — Chi tiêu từng là tab duy nhất thiếu hành động thêm tại chỗ. Thay luôn vai trò fallback khi sync-conflict (nú FAB ẩn thì nút này vẫn ở).
- **Chốt chặn trùng tên (owner, review round 5):** hook `useDuplicateConfirm` dùng chung — thêm đúng tên đã có (trim/case-insensitive) thì dừng lại hỏi "Đã có món trùng tên — vẫn thêm nữa?" (tone primary, không đỏ vì không phá hoại). Áp dụng: hành lý (dialog + thanh docked), đặt chỗ (thêm mới), hoạt động (cùng ngày — khác ngày như "Ăn sáng" mỗi sáng là hợp lệ). **Chi tiêu miễn trừ** — trùng số tiền/ghi chú là đời thường. Hủy không chỉ đóng bảng hỏi mà còn **xóa luôn tên đã gõ** (feedback chủ dự án: chữ cũ nằm lì trong ô nhập bắt người dùng xóa tay) — form/bar vẫn mở sẵn cho tên mới.

### Đợt sau phase-8 — 3 mục out-of-scope được chọn (chủ dự án chốt; bỏ qua "Khoảng cách/thời gian di chuyển")

- **Nền đăng nhập CSS thuần (thay ảnh login-planner.webp):** cảnh bàn làm việc 100% CSS (`.login-scene` + `.login-veil` trong index.css — sổ mở, bút chì, cà phê, bản đồ gấp, note, vé, cây, kẹp giấy; chấm bi + vệt sáng bằng gradient/pseudo-elements), mockup `mockup/login-css-art.html` đã duyệt. **Full-bleed toàn màn cả hai bố cục** — hết panel ảnh riêng ở desktop, nền trải qua cả vùng form; veil tối đồng nhất giữ tương phản chữ trắng + 3 chip kính tối; thẻ form `bg-white/94 backdrop-blur` nổi trên nền. Vật cảnh co/dời ở breakpoint lg. **Xóa `public/img/login-planner.webp`** — app không còn file ảnh nội dung nào (chỉ còn icon PWA vốn là ngoại lệ kỹ thuật); spec §3.1 + AGENTS.md cập nhật tương ứng. Logic đăng nhập/đăng ký/reset không đổi một dòng.
- **Hoàn tác khi xóa chi tiêu/đặt chỗ (thay hỏi xác nhận):** đúng nguyên tắc 5 spec §1.2 "hoàn tác hơn hỏi lại", thống nhất với xóa hoạt động/hành lý. `restoreExpense` (về đúng index cũ, clamp) + `restoreBooking` (chèn lại rồi sort theo start — index không còn nghĩa vì list luôn sorted); no-op nếu id đã quay lại (double-undo an toàn). Focus sau xóa chuyển tới nút xóa của dòng kề (cùng lý do review PR #38). ConfirmDialog xóa khỏi cả hai view.
- **Skeleton đồng bộ lần đầu:** (a) danh sách chuyến — store rỗng + pull đang chạy (`useSync.pulling` mới expose từ initialSync) → khung xương 3 thẻ xám đúng ngôn ngữ StartSkeleton thay vì empty-state nói dối một nhịp; pull xong mới hiện "Chưa có kế hoạch nào" nếu tài khoản thật sự trống. (b) bản đồ — Suspense fallback từ `null` thành lưới tile xám pulse + icon pin trong đúng khung cao cố định của map, aria-busy + sr-only "Đang tải bản đồ…". Cả hai pulse chỉ motion-safe.
- **Kiểm chứng:** `ui8.test.tsx` 5 test (xóa ngay không dialog + undo về đúng vị trí cho cả hai loại, double-undo no-op, skeleton hiện/không hiện đúng điều kiện); login.test/ui1.test cập nhật hợp đồng scene CSS (có `.login-scene` aria-hidden + `.login-veil`, không còn `<img>` nền). Ảnh chụp localhost thật 1280×800 + 390×844: scene full-bleed đúng mockup, không overflow ngang.

### Spiderfy marker trùng tọa độ + ghi chú món chuẩn bị (chủ dự án chốt hướng A)

- **Spiderfy (bản đồ Lịch trình):** hai hoạt động cùng exact tọa độ (nhận/trả phòng cùng khách sạn, cano-và-tắm cùng bãi) trước đây xếp chồng đúng một pixel ở MỌI mức zoom — marker sau che kín marker trước, mất cả click lẫn số thứ tự. Giờ các mốc trùng **xòe thành vòng tròn nhỏ quanh điểm thật** (hàm pure `spiderfy` trong `src/features/map/spiderfy.ts`): phân bố đều bắt đầu từ đỉnh, bán kính tính theo `max(22, 16/sin(π/k))` để đĩa 28px luôn chừa ≥4px khí kể cả khi nhóm đông; chấm tâm `.mk-center` 10px màu ngày (không tương tác) neo vị trí địa lý thật. Offset theo PIXEL màn hình qua option `offset` sẵn có của MapLibre Marker — đúng bản chất vì overlap-exact là zoom-independent; popup cộng thêm offset để mũi nhọn chỉ đúng marker đã xòe chứ không chỉ vào chấm tâm. Mốc đơn lẻ offset [0,0] — ngày không trùng y nguyên như cũ. Chỉ xử lý trùng EXACT (case đời thường: cùng một Place); trùng-gần-theo-zoom là bài toán clustering khác, không động vào.
- **Ghi chú món chuẩn bị:** `ChecklistItem.note` optional (≤500 chữ, schema trip + template đều mang theo — zod strip unknown keys nên thiếu là server xóa mất). Hiển thị nhỏ `text-xs text-slate-500` ngay dưới tên món (chủ dự án chốt); KHÔNG gạch ngang khi đã tick vì là metadata vẫn cần đọc. Nhập/sửa: nút bút-note (NotebookPen) trên từng dòng mở inline editor ngay trong dòng — Enter/blur lưu, Escape hủy không lưu, rỗng = xóa note; nút đổi màu brand khi đã có note (trạng thái không chỉ nhờ màu — bản thân note hiển thị bên dưới). Dialog speed-dial thêm ô Ghi chú (nhập ngay lúc tạo); thanh quick-add docked giữ nguyên một hàng vì tốc độ nhập dồn — note thêm sau bằng nút trên dòng (progressive disclosure, không đánh thuế màn hình lên 100% người dùng cho một trường thi thoảng mới dùng). Templates mang note qua vòng đời save/apply; danh tính merge vẫn là text+group (note chú thích, không làm món "khác đi").
- **Kiểm chứng:** `spiderfy.test.ts` 5 test pure (đơn lẻ zero-offset, cặp đối xứng ≥32px, vòng đều mọi kích thước, nhóm độc lập); `tripMap.test.tsx` mở rộng recording-fake bắt cả `offset` — integration test chứng marker trùng nhận offset đối xứng + đúng một chấm tâm tại tọa độ thật, ngày không trùng không có chấm nào. `ui3.test.tsx` 7 test note (hiển thị text-xs cùng row, editor prefill/Enter/blur/Escape/xóa-rỗng, không bump version khi không đổi, template round-trip).

### Đặt chỗ → chi tiêu một chạm + sửa ngân sách trong thẻ chi tiêu (chủ dự án chốt)

- **Giá đặt chỗ KHÔNG tự chảy vào chi tiêu** — đặt chỗ ≠ đã trả tiền (khách sạn trả khi check-out, vé mua hộ). Thay vào đó: lưu đặt chỗ mới có giá → toast thêm nút **`Ghi chi …đ`** (một chạm, không bắt buộc). Expense tạo ra mang `bookingId` — link này là chốt chặn duplicate ở gốc (`logBookingExpenseOnce` no-op nếu đã có), nên tiền không bao giờ vào hai lần; case khách sạn check-in trùng vẫn an toàn vì người dùng quyết ở cả hai đầu. Danh mục map theo loại (bay/xe/tàu→Di chuyển, khách sạn→Lưu trú), ngày = ngày khởi hành, note = tên đặt chỗ, paymentMethod theo lần ghi trước. Áp dụng cả hai đường thêm (speed dial TripPage + in-tab BookingsView); chỉ khi THÊM MỚI — edit không hỏi lại.
- **Sửa ngân sách trong thẻ chi tiêu**: nút bút cạnh "Đã chi / Ngân sách" → dialog một ô (prefill, parseVnd chấp nhận dấu chấm ngàn, validate giống form tạo chuyến, để trống = bỏ ngân sách). Lưu qua `updateTripInfo` với ngày/tên nguyên vẹn nên days+activities giữ nguyên. Trước đây chỉ sửa được từ trang danh sách chuyến — phiền đúng lúc đang xem chi tiêu.
- **Schema**: `Expense.bookingId` optional additive — zod strip unknown keys nên bắt buộc khai báo, không cần migration.

### Đặt chỗ nằm trong lịch trình ngày (chủ dự án duyệt mockup `booking-timeline.html`)

- **Một nguồn dữ liệu:** đặt chỗ KHÔNG bị chép thành hoạt động. Lịch trình, Hôm nay và bản đồ chỉ đọc `trip.bookings` rồi xếp dòng ảo theo giờ (`src/features/bookings/bookingTimeline.ts`, hàm pure). Sửa/xóa ở một chỗ thì mọi nơi đổi theo. Hàng chip vàng phía trên danh sách bị bỏ.
- **Dòng nào, ngày nào:** máy bay/tàu/xe/khác có 1 dòng ở ngày đi, đúng giờ đi. Khách sạn có 2 dòng: "Nhận phòng" (start) ở ngày đến và "Trả phòng" (end) ở ngày đi. Cùng một phút thì trả phòng → chuyến xe/bay → nhận phòng. Đặt chỗ chỉ có ngày thì đứng đầu ngày, ghi "Trong ngày".
- **Vị trí cố định (quyết định 4):** dòng nằm ngay sau hoạt động cuối cùng có giờ ≤ giờ đặt chỗ. Thứ tự hoạt động của người dùng không bao giờ bị xáo; hoạt động chưa ghi giờ không đẩy dòng đi. Dòng đặt chỗ không phải item của dnd-kit, nên không có tay kéo.
- **Không tích, không số (quyết định 1):** mốc trên rail là ô vuông bo góc có icon (lucide: LogIn/LogOut cho khách sạn, phương tiện cho loại khác), còn hoạt động là chấm tròn đánh số màu ngày. Phân biệt bằng hình + icon + nhãn chữ (MÁY BAY / NHẬN PHÒNG…) + chevron, không chỉ bằng màu. Cả dòng là một nút ≥ 56px, aria-label đầy đủ; bấm thì mở form sửa đặt chỗ tại chỗ (TripPage giữ dialog), không chuyển tab. Bảng desktop cũng chen dòng đặt chỗ theo cùng quy tắc.
- **Hôm nay (quyết định 2):** dòng đặt chỗ nằm chung danh sách "Còn lại hôm nay" theo giờ; không tính vào tiến độ (hero ghi "Đặt chỗ không tính vào tiến độ"), không thành "Tiếp theo", không sang "Đã xong". Đã qua giờ thì hiện nhãn "Đã qua" và nền trắng, không làm mờ bằng opacity (giữ tương phản, cùng lý do review UI-3). Không còn hoạt động thì tiêu đề đổi thành "Đặt chỗ hôm nay".
- **Bản đồ (quyết định 3):** chỉ đặt chỗ có tọa độ mới có marker `.mk-booking` (ô vuông, icon lucide clone từ một sprite ẩn do React render, vì marker MapLibre là DOM thuần). Mỗi đặt chỗ 1 marker kể cả khi ngày có cả nhận và trả phòng. Marker không nằm trên đường nét đứt, vẫn spiderfy chung với hoạt động trùng tọa độ, bấm được bằng Enter/Space. Popup có "Sửa đặt chỗ" + Google Maps. Chú giải thêm mục "Đặt chỗ"; ô tóm tắt bản đồ trên điện thoại ghi "· N đặt chỗ".
- **Kiểm chứng:** `bookingTimeline.test.ts` 6 test pure; `bookingTimelineUi.test.tsx` 5 test (thứ tự trên rail, không tích/kéo/số, trả phòng ngày 4 + sửa tại chỗ, bảng desktop, Hôm nay "Đã qua" + tiến độ); `bookingMarkers.test.tsx` 4 test (marker vuông + icon + aria, route chỉ nối hoạt động, popup sửa, spiderfy chung). Mutation thủ công 6 chỗ đều bị test bắt.

### Ngày ngoài khoảng kế hoạch — cảnh báo mềm + đánh dấu bền + mục "Ngoài kế hoạch" (issue #61)

- **Không chặn lưu:** chi trước chuyến và trả phòng/về sau chuyến là hợp lệ. `OutsideRangeNote` (dùng chung) hiện dòng cảnh báo **màu hổ phách + icon + chữ** ngay dưới ô ngày của form Đặt chỗ (cả khởi hành/nhận phòng và đến nơi/trả phòng) và form Chi tiêu — dựa trên giá trị đã cam kết (blur/chọn lịch), không kiểm từng phím.
- **Dấu hiệu bền sau khi lưu:** thẻ đặt chỗ có chip `Ngoài kế hoạch` (`Chip` tone amber); nhóm ngày chi tiêu ngoài khoảng có cùng chip ở header. Suy ra lúc render từ `startDate/endDate` — không đổi schema.
- **Không còn biến mất âm thầm:** mục `Ngoài kế hoạch (N)` thu gọn ở cuối danh sách hoạt động của Lịch trình (mặc định đóng, số đếm luôn hiện). Mỗi mốc ngoài khoảng vẽ bằng đúng `BookingTimelineRow` (cùng ngôn ngữ timeline), nhóm theo ngày; bấm mốc = mở form sửa ngày. Lấy sự kiện bằng `bookingEventsOn` chỉ trên các ngày ngoài khoảng → không trùng với các dòng trong ngày.
- **Định nghĩa "ngoài":** booking ngoài khi MỘT trong các ngày nó hiện trên lịch trình nằm ngoài `[startDate, endDate]` (hai đầu tính trong khoảng) — cùng quy tắc với `bookingEventsOn` (`bookingDates` trong `src/lib/tripRange.ts`): khách sạn tính ngày nhận VÀ ngày trả phòng; máy bay/tàu/xe/khác chỉ tính ngày đi. Chuyến bay đêm có ngày đến sau chuyến đi nhưng ngày đi trong khoảng: KHÔNG có chip, không vào "Ngoài kế hoạch", form không cảnh báo ở ô "Đến nơi" — vì nó vẫn hiện ở ngày đi (review PR #60).
- **Không đổi:** ngày mặc định của chi tiêu vẫn là hôm nay; hoạt động không liên quan (không thể ra ngoài khoảng về cấu trúc); luồng lưu/sửa/xóa/hoàn tác giữ nguyên.
- **Kiểm chứng:** `src/features/itinerary/outsideRange.test.tsx` 10 test (biên hai đầu khoảng, khách sạn có ngày trả ngoài, cảnh báo đặt chỗ/chi tiêu có và không, vẫn lưu được, chip đặt chỗ/chi tiêu chỉ với mục ngoài, mục thu gọn ẩn khi trống, mở ra đúng mốc, bấm mốc mở form). Thời gian hệ thống được cố định trong test vì phân loại Sắp tới/Đã qua phụ thuộc giờ thật.
