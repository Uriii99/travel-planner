# UI/UX Design — Sổ Tay Chuyến Đi

> **Đổi tên (12/12/2026, `v0.9.3`):** "Sổ Tay Kế Hoạch" → **"Sổ Tay Chuyến Đi"** (PR #98). Trước đó: "Sổ Tay Hành Trình" (UI-1, `v0.6`) → "Sổ Tay Kế Hoạch" (04/12/2026). Các mục lịch sử giữ tên đã dùng lúc làm việc đó; trạng thái hiện tại xem từng mục "Hiện tại".

Tài liệu thiết kế giao diện cho toàn app, viết **từ ngoài vào trong**: bản sắc → quy tắc chung → từng lớp màn hình → đề xuất nâng cấp → thứ tự làm. Mỗi màn ghi **Hiện tại** (code đang chạy — cập nhật sau mỗi đợt GĐ 6) và **Đề xuất**; trạng thái từng điểm: ✅ đã làm (ghi đợt) · ⏳ chưa làm / dời đợt sau · ✖ quyết định không làm. **Cập nhật lần cuối: 12/12/2026, theo code `v0.9.3`.** Các mục "Hiện tại" mô tả code đang chạy; các mục "Đề xuất → trạng thái" và "Trước UI-n" giữ lịch sử từng đợt.

- Là gì / tính năng: [README.md](../README.md) · Tiến độ: [Roadmap](./roadmap.md) · Luồng chạy, z-index: [Architecture](./architecture.md) · Quy trình: [Development guide](./development.md)
- Ràng buộc không đổi: 0đ/tháng, không font web / thư viện UI mới, CSP không `unsafe-inline` (không `style=` tùy ý, màu marker qua class), offline-first theo userId, `Asia/Ho_Chi_Minh`, bản đồ chuẩn chủ quyền Việt Nam (không “đường lưỡi bò”, ghi rõ Hoàng Sa / Trường Sa).

---

## 1. Bản sắc & ngôn ngữ thiết kế

### 1.1. Chất riêng: "sổ tay hành trình + trạm điều phối thực địa"

| Khi nào | Vai trò của app | Cảm giác cần có |
| :--- | :--- | :--- |
| Trước chuyến (laptop, ngồi yên) | **Sổ tay**: ghi chép, sắp xếp, nhập từ Sheet | Gọn, nhiều thông tin, bảng + bản đồ cạnh nhau |
| Trong chuyến (điện thoại, đang đi, nắng, 4G chập chờn) | **Trạm điều phối**: việc tiếp theo, chỉ đường, ghi tiền | Một tay, chữ to, nút to, biết ngay mình đang offline hay đã lưu |
| Sau chuyến | **Sổ tổng kết**: chi bao nhiêu, đi được gì | Con số rõ, sao chép gửi Zalo |

Không phải: app đặt tour, mạng xã hội du lịch, feed gợi ý. **Không** banner quảng cáo, không gamification (ngoại lệ duy nhất có ảnh: dải phong cảnh ở màn đăng nhập — §3.1), không "khám phá". Mọi pixel phục vụ chuyến đi *của mình*.

### 1.2. Sáu nguyên tắc (dùng để phân xử khi phân vân)

1. **Ngón cái trước** — trên điện thoại, hành động chính nằm ở 1/3 dưới màn hình; vùng chạm ≥ 44×44 px; không có thao tác chỉ làm được bằng cử chỉ ẩn (vuốt, giữ lâu) — luôn có nút tương đương.
2. **Hôm nay trước tiên** — đang trong chuyến thì mở app là thấy *việc tiếp theo*, không phải danh sách.
3. **Trạng thái thật, luôn thấy** — Đã lưu / Đang lưu / Offline / Xung đột / Lỗi không bao giờ bị giấu; dữ liệu chưa đồng bộ không bao giờ mất âm thầm.
4. **Việt Nam đúng chuẩn** — `dd/mm/yyyy`, "Thứ 7", `1.500.000đ`, giờ 24h `14:30`, bản đồ chủ quyền; văn phong tiếng Việt ngắn, không dịch máy.
5. **Hoàn tác hơn hỏi lại** — thao tác đảo ngược được (đánh dấu, xóa hoạt động, nhập) thì làm ngay + "Hoàn tác"; chỉ hỏi xác nhận với việc không đảo ngược được (xóa chuyến, xóa dữ liệu máy).
6. **Nhẹ là tính năng** — font hệ thống, icon Lucide sẵn có, biểu đồ CSS; mỗi đề xuất phải ghi chi phí bundle/precache nếu có.

### 1.3. Màu sắc

Giữ bảng màu đã duyệt từ mockup (đang dùng trong code), chỉ **đặt tên ngữ nghĩa** để dùng nhất quán. ✅ UI-1: đã khai báo trong `src/index.css` bằng `@theme` của Tailwind v4 (không thêm gói) — dùng class `brand-*`, `bg-paper`; không viết hex trong component.

| Token (đề xuất) | Giá trị | Dùng cho | Nguồn hiện tại |
| :--- | :--- | :--- | :--- |
| `brand-50…900` | **Aqua Splash** — `400` = `#85CED1` nền nút chính (chữ mực `brand-900` `#0F3D42` = 6.65:1, **không bao giờ chữ trắng**), `500` = `#6BBEC2` hover, `700` = `#176B70` chữ link/brand trên nền sáng (6.23:1), `800` = `#115256` hover, `100` = `#E3F4F5` nền chip nhẹ (chủ dự án chốt trong phase-8 từ mockup `docs/ui-ux-plan/mockup-aqua/`, thay thang cyan đậm "Biển & hoàng hôn") | Nút chính, FAB, link, ngày đang chọn, ô logo, `theme-color` PWA (`#176B70`), marker "chưa đi", đường lộ trình | `@theme` trong `src/index.css` |
| `tomato-50…900` | **cam san hô hoàng hôn** | Chỉ còn **trang trí** từ phase-8: dải màu san hô nhạt (`tomato-300`) trên một số thẻ kế hoạch. Màu "lúc này" đã chuyển sang amber `accent` (xem dưới). **Không** dùng cho lỗi (lỗi vẫn `red`) | `@theme` |
| `sage-50…900` | **xanh cây cọ**, `500` = `#059669` (icon 3.77:1), `600` = `#047857` (chữ trắng 5.48:1) | Hành lý / tiến độ / đã đi | `@theme` |
| `ink` / `ink-muted` | slate-800 / slate-500 | Chữ chính / phụ | khắp nơi |
| `paper` | `#F4F9F9` (trắng ánh xanh ngọc lạnh) nền trang, trắng cho thẻ | Nền trang / thẻ | `@theme`, `body` |
| `line` | slate-200 | Viền, phân cách — cũng là **màu viền mặc định** (`@layer base` trong `index.css`: Tailwind v4 cho `border` trơn lấy `currentColor`, thẻ ra viền đen) | khắp nơi |
| `field` (GĐ 8 UI-1) | `#808da1` — 3.36:1 trên trắng, 3.18:1 trên giấy | **Viền control**: ô nhập, ô chọn, ô tick, nút bật/tắt (WCAG 1.4.11 ≥ 3:1; `slate-300` cũ 1.48:1). Nút viền đứt ("Thêm hoạt động") là control nên cũng dùng `field`; chỉ **khung trang trí** viền đứt (ô trống, vùng gợi ý) vẫn `slate-300` | `@theme`, `border-field` |
| `slate-500` (chỉnh, GĐ 8 UI-1) | `#5f6e82` (Tailwind gốc `#64748b` chỉ 4.498:1 trên giấy) | Chữ phụ — **xám nhạt nhất được dùng cho chữ/icon**; `slate-400` chỉ cho viền/trang trí | `@theme` |
| `done` | `#16a34a` | Đã đi, đã lưu | `STATUS_BG`, `.mk-done` |
| `skipped` | `#94a3b8` | Bỏ qua (mờ, không đỏ — bỏ qua không phải lỗi) | `STATUS_BG` |
| `warn` | amber-50/700 | Offline, cảnh báo nhập, ngân sách ≥ 80% | SyncStatus, OfflineBar, Import |
| `danger` | red-50/600/700 | Xung đột, lỗi, vượt ngân sách, xóa | SyncStatus, banner trong SyncBadge |
| `accent` (thay `spend` rose-600) | **vàng cát / nắng** `400` = `#e6b25a`, chữ `accent-950` = 8.26:1 | **Màu "lúc này"** (phase-8 revision, thay tomato đỏ): nút "Xem lịch hôm nay", thanh ngày hôm nay, chấm "tiếp theo", khối đầu Hôm nay, chip "còn N ngày"; nhãn đặt chỗ; "Ngày đầu"; dải băng dính trang trí. Đỏ chỉ còn cho lỗi/nguy hiểm | `@theme`, `TAPE_CLS` trong `components/ui.ts` |
| `pick` | `#dc2626` | Điểm đang chọn trên bản đồ | `.mk-pick` |

Màu loại hoạt động (giữ nguyên, nền 10% + chữ đậm): Tham quan `#0ea5e9` · Ăn uống `#f97316` · Di chuyển `#8b5cf6` · Lưu trú `#10b981` · Mua sắm `#ec4899` · Khác `#64748b` (`src/features/itinerary/categories.ts`).

Màu danh mục **chi tiêu** (phase-8 revision, `--color-cat-*` trong `index.css` — mỗi danh mục một cặp: base đậm cho chữ/icon + fill tươi cho thanh/khối; họ màu gốc giữ nguyên chỉ tươi sáng hơn): Ăn uống đỏ-hồng `#F0617A` · Vé tham quan aqua `#3FC1C9` · Di chuyển amber `#EBAE45` · Lưu trú xanh mint `#3DBE8B` · Mua sắm / Khác xám-teal trung tính — **không còn tím** trong chip danh mục (`src/features/expenses/categories.ts`).

**Nguyên tắc "Aqua Splash" (phase-8 revision, kế thừa "Biển & hoàng hôn"):** màu gợi một chuyến ra biển — **aqua** `#85CED1` làm chủ đạo (nút chính, FAB, ngày đang chọn) với **chữ mực đậm** `#0F3D42` thay chữ trắng vì aqua là màu sáng; **cát/nắng** amber làm màu "lúc này" (Hôm nay, tiếp theo, còn N ngày); **cây cọ** (hành lý, đã đi) trên nền trắng ánh xanh ngọc lạnh `#F4F9F9`. Khối màu **phẳng** (không gradient tối, không kính mờ ngoài ảnh đăng nhập); mỗi khu một màu với ô icon đặc; dải băng dính cát là chi tiết "làm tay". Logo và icon PWA dùng cùng bảng màu (`brand-mark.svg` nền `#85CED1→#5FB7BC`).

Quy tắc:
- **Màu không bao giờ là tín hiệu duy nhất** — luôn kèm icon hoặc chữ (Đã đi ✓, Offline ☁̸, Xung đột ⚠).
- Một màn chỉ có **một** nút `brand` đặc (hành động chính); còn lại viền hoặc chữ.
- Đỏ chỉ dành cho lỗi / phá hủy / vượt ngân sách — không dùng trang trí.
- Tương phản chữ ≥ 4.5:1 (đọc dưới nắng): chữ phụ tối thiểu slate-500 trên trắng, không dùng slate-400 cho thông tin cần đọc.
- **Dark mode: hoãn.** Dùng ngoài trời ban ngày là chính; ưu tiên tương phản cao. Khi làm thì dùng token ở trên (`dark:` chưa có chỗ nào trong code — làm một lần qua token, không rải class).

### 1.4. Chữ (typography)

- Font: **font hệ thống** (`system-ui`) — 0 KB, có dấu tiếng Việt đầy đủ trên mọi máy, không request mạng (hợp CSP + offline). Không dùng font web.
- Số tiền, giờ, ngày, mã đặt chỗ: `tabular-nums` (cột số thẳng hàng); mã đặt chỗ `font-mono`.

| Vai trò | Cỡ / độ đậm (Tailwind) | Ví dụ |
| :--- | :--- | :--- |
| Tiêu đề trang | `text-2xl font-bold` | "Kế hoạch của tôi" |
| Tiêu đề khối | `text-lg font-semibold` | "Ngày 1 · Thứ 7 08/08" |
| Thân | `text-base` (mobile) / `text-sm` (bảng desktop) | tên hoạt động |
| Phụ | `text-sm text-slate-500` | địa điểm, ghi chú |
| Nhãn nhỏ | `text-xs` | chip loại, trạng thái |
| **Số lớn "Hôm nay"** | `text-3xl font-bold tabular-nums` | giờ hoạt động tiếp theo, tổng đã chi |

Tối thiểu `text-xs` (12 px) cho chữ cần đọc; ô nhập trên mobile ≥ 16 px (iOS không tự phóng to).

### 1.5. Khoảng cách, bo góc, chiều sâu, chuyển động

- Lưới 4 px (thang Tailwind). Lề trang `px-4`; khoảng giữa thẻ `space-y-2`; trong thẻ `p-3`.
- Bo góc: thẻ / dialog `rounded-2xl`; nút / ô nhập `rounded-xl`; chip / badge `rounded-full`.
- Bóng: chỉ cho thứ nổi (FAB, dialog, banner, marker) — thẻ dùng viền `line`, không bóng.
- Chuyển động ≤ 150 ms, chỉ để báo thay đổi (marker phóng to, dialog mở); tôn trọng `prefers-reduced-motion` (spinner `animate-spin` được miễn trừ — nó là dấu hiệu duy nhất app đang làm việc). Token (GĐ 8 UI-1): đường cong `ease-brand`; thời lượng `duration-(--motion-fast)` 120 ms · `--motion-base` 200 ms · `--motion-exit` 140 ms (Tailwind v4 không có namespace duration nên không có utility `duration-fast`).
- Cố định `safe-area-inset-bottom` cho mọi thứ dính đáy (thanh tab, FAB) — iPhone có thanh home.

### 1.6. Trạng thái tương tác

| Trạng thái | Cách thể hiện |
| :--- | :--- |
| Hover (desktop) | nền `slate-100` / đậm hơn một bậc |
| Nhấn (mobile) | `active:` đậm hơn một bậc — không có hover trên cảm ứng |
| Focus bàn phím | `focus-visible:ring-2 ring-brand/40` — bắt buộc với mọi nút |
| Tắt | `opacity-50` + `cursor-not-allowed` + lý do gần đó nếu không hiển nhiên ("Chọn ít nhất 1 dòng") |
| Đang chạy | spinner `LoaderCircle` trong nút + giữ nguyên độ rộng nút, không cho bấm lần 2 |
| Lỗi ô nhập | viền đỏ + câu ngắn ngay dưới ô (không chỉ `alert`) + `aria-invalid` |

### 1.7. Thang z-index (khớp `src/lib/z.ts`)

```
cardMenu 20 = activityMenu 20 < dockedBar 30 < conflictBanner 40 < versionStamp 50
< stickyBar 900 = bottomNav 900 < header 1000 < fabScrim 1050 < fab 1100
< updatePrompt 1150 < accountMenu 1200 = toast 1200 < modal 1300
(trong khung bản đồ: mapControl 2, mapPopup 3)
```

- Mọi lớp nổi mới **phải** thêm hằng số vào `src/lib/z.ts`, không viết số tay (AGENTS.md).
- Cập nhật 12/12/2026: `invalidBanner` đã gộp vào `conflictBanner` (cùng một khối banner trong `SyncBadge`); thêm `accountMenu` (menu tài khoản, 1200), `updatePrompt` (thanh "Có bản mới", 1150), `fabScrim` (1050), `versionStamp` (50).
- ✅ UI-1: đã thêm `bottomNav` (= `stickyBar`, thanh tab đáy) và `toast` (1200 — trên FAB, dưới modal); banner xung đột / dữ liệu lỗi trong `SyncBadge` đã dùng `Z.conflictBanner` / `Z.invalidBanner` thay `z-40` / `z-[45]` viết tay.
- ✅ UI-3: `dockedBar` (30) cho ô thêm món dính đáy ở Hành lý — cố ý **dưới** banner xung đột (cùng vị trí trên mobile), để nút "Giữ bản của tôi / Dùng bản trên máy chủ" luôn bấm được. Thanh tiến độ dính đầu dùng `stickyBar`.

### 1.8. Giọng văn

- Ngắn, chủ động, nói việc người dùng làm được: "Chưa có ngày — Gán ngày", không "Lỗi: thiếu trường date".
- Lỗi không đổ lỗi, luôn có lối ra: "Không lưu được lên máy chủ. Thay đổi vẫn nằm trên máy này — sẽ thử lại khi có mạng."
- Số: `1.500.000đ`, gõ được `1tr5`; ngày `08/08`, có năm khi khác năm hiện tại; thứ: "Thứ 7", "Chủ nhật".

---

## 2. Khung tổng thể (shell) & điều hướng

```
Lớp 1  Cửa ngõ        Đăng nhập · Tạo tài khoản · Quên mật khẩu · Offline có phiên cache · Lỗi máy chủ
          │
Lớp 2  Danh sách      Kế hoạch của tôi   (Đang đi ▸ Sắp tới ▸ Đã qua) · Tạo · Nhập
          │
Lớp 3  Chuyến đi      Hôm nay · Lịch trình (Thẻ/Bảng/Bản đồ) · Đặt chỗ · Chi tiêu · Hành lý
                      + Nhập vào chuyến · + Chi tiêu (mọi nơi) · Sửa chuyến · Xuất/Nhân bản
```

### 2.1. Header (mọi màn sau đăng nhập)

**Hiện tại (sau UI-1):** cao 56 px (`top-14`), `Z.header`.
- Trong chuyến: ← · tên chuyến + khoảng ngày (1 dòng, cắt gọn) · **Nhập** và **Xuất Excel** (từ `lg`: hai nút có chữ, 40 px; dưới `lg`: một nút `ArrowDownUp` mở menu có "Nhập lịch trình" và "Xuất Excel", mỗi mục 48 px) · **`SyncStatus`** · avatar (AccountMenu: thoát, xóa dữ liệu máy). Khi đang tạo file Excel: nút hiện vòng quay "Đang tạo…", `aria-busy`, không bấm lại được. *(12/12/2026, `TripHeaderActions.tsx`.)*
- Danh sách chuyến: icon sổ tay + "Sổ Tay Chuyến Đi" · `SyncStatus` · avatar.
- Dưới header: **`OfflineBar`** khi mất mạng.
- (Trước UI-1 trạng thái đồng bộ là viên cố định ở góc dưới trái — đã bỏ.)

**Đề xuất → trạng thái:**
- ✅ `SyncStatus` **bấm được** → panel: trạng thái đầy đủ, "Đồng bộ xong lúc HH:MM" (`lastSyncedAt`, không lưu qua lần mở), số chuyến có thay đổi chờ gửi, nút "Đồng bộ ngay" (`syncNow`; offline thì tắt và ghi "Cần mạng để đồng bộ"). Nhãn ngắn trên viên: Đã lưu / Đang lưu / Chờ gửi / Offline / Xung đột / Lỗi.
- ✅ Dải `warn` "Đang offline — mọi thay đổi vẫn được lưu trên máy này và tự gửi khi có mạng", đóng được, hiện lại ở lần mất mạng sau.
- ✖ Menu ⋯ ở header chuyến: **không làm** — header chỉ còn 5 phần tử, vừa 360 px; Xuất / Nhân bản nằm ở menu ⋯ của thẻ chuyến (§4).

### 2.2. Điều hướng trong chuyến — ✅ **đã làm ở UI-1**

**Hiện tại (sau UI-1):** mobile (< `lg`): 5 tab là **thanh dính đáy** (`fixed bottom-0`, `Z.bottomNav`, `pb-[env(safe-area-inset-bottom)]`, `viewport-fit=cover` trong `index.html`), icon 20 px + nhãn 11 px, tab đang chọn chữ `brand-700` nền `brand-50`; **speed dial** (`src/components/SpeedDial.tsx`, UI-6 — thay FAB `+ Chi tiêu` và các FAB theo tab trước đó): một nút tròn `+` ngay trên thanh ở **mọi tab**, mở ra các mục + Hoạt động / + Chi tiêu / + Đặt chỗ / + Hành lý; ẩn khi có xung đột; ở tab Hành lý nâng lên trên ô thêm món (`lifted`, chỉ dưới `lg`); `main` chừa `pb-[calc(9rem+safe-area)]`. Desktop (`lg+`): thanh tab dính dưới header như cũ, dial ở `bottom-6`. Trang danh sách **không có nút nổi** (FAB `+ Chi tiêu` ở đó đã bỏ ở UI-6).

*Trước UI-1:* 5 tab là thanh dính **dưới header, trên đầu màn**; FAB ở `bottom-16 right-3`.

**Vấn đề (lý do đổi):** cầm máy một tay, tab ở trên cùng ngoài tầm ngón cái; FAB và nội dung đáy (nút trong thẻ cuối) chồng nhau; 5 tab chữ nhỏ `text-xs` trên 360 px.

**Thiết kế (mobile < `lg`):**

```
┌───────────────────────────────┐
│ ←  Quy Nhơn 3N2Đ     ● Đã lưu ⋯│  header 56px
├───────────────────────────────┤
│                               │
│          nội dung tab         │
│                               │
│                         ( + ) │  speed dial — ngay trên thanh tab
├───────────────────────────────┤
│ Lịch  Hôm nay  Đặt chỗ Chi Hành│  bottom nav 56px + safe-area
│   ●       ▢      ▢      ▢   ▢ │  icon 22px + nhãn 11px
└───────────────────────────────┘
```

- ✅ #10: thứ tự tab **Lịch trình · Hôm nay · Đặt chỗ · Chi tiêu · Hành lý** (lập kế hoạch là nền của chuyến, đọc trái→phải trước; chuyến đang đi vẫn MỞ vào Hôm nay — chỉ đổi thứ tự hiển thị).
- Thanh tab chuyển xuống đáy (`Z.bottomNav`), icon + nhãn, tab đang chọn tô `brand`. Desktop (`lg+`) giữ thanh tab trên như hiện tại (chuột, màn rộng).
- Ghi tiền < 10 giây giữ qua **speed dial** (UI-6): `+` → "+ Chi tiêu", có ở mọi tab trong chuyến (kể cả Hôm nay). (Dialog mở thì nằm trên dial theo `Z.modal`, không cần ẩn riêng.)
- Nội dung có `pb` đủ cho thanh tab + dial — đã kiểm ảnh chụp 390 px: thẻ cuối không bị che.
- Banner xung đột / dữ liệu lỗi và toast cũng nằm trên thanh tab (`bottom-[calc(…+safe-area)]`), desktop `bottom-6`.

### 2.3. Mẫu dùng chung (primitives) — để mọi màn nhất quán

Chỉ là component React + class Tailwind, không thư viện:

| Mẫu | Dùng khi | Ghi chú |
| :--- | :--- | :--- |
| `Button` (primary / secondary / ghost / danger) | mọi nút | ✅ UI-3: `src/components/Button.tsx` (loading = spinner + `aria-busy` + chặn bấm lần 2, mặc định `type="button"`); chuỗi class `btnPrimary`… chuyển từ `Dialog.tsx` sang `src/components/ui.ts` (thêm `focus-visible:ring-2`, biến thể ghost) để dùng cả cho `<a>`/`<label>` |
| `Chip` | loại, trạng thái, ngày | màu theo token |
| `EmptyState` | danh sách rỗng | icon + 1 câu + 1–2 nút; xem §6 |
| `Toast` + Hoàn tác | sau thao tác đảo ngược được | `Z.toast`, tự ẩn 5 s, có `role="status"`. Nền `brand-800`, chữ trắng, nút và ✕ `brand-200`, vòng focus `brand-200` (#81). Hai nút (Sửa + Hoàn tác) xuống hàng riêng dưới chữ, khung `flex-wrap`, ✕ ở hàng trên ngay sau chữ (cả trong DOM, để thứ tự Tab khớp với mắt nhìn); một nút giữ bố cục cũ (#80) |
| `Sheet` (bottom sheet) | chọn nhanh / sửa trên mobile (ngày, loại, menu ⋯, sửa dòng nhập) | ✅ UI-4: `src/components/Sheet.tsx` — `Dialog` neo đáy + tay cầm (khe `top` của `Dialog`, phía trên tiêu đề); kéo tay cầm xuống > 80 px → đóng, ngắn hơn → bật lại; nút ✕ giữ song song; chỉ tay cầm bắt cử chỉ (cuộn nội dung không bị chiếm); độ dời qua CSSOM. Dùng đầu tiên: "Sửa dòng" ở xem trước nhập |
| `DateInput` | mọi ô ngày | **đã có** — luôn `dd/mm/yyyy` + thứ |
| `TimeInput` | mọi ô giờ | ✅ polish v0.7 (issue #5): `src/components/TimeInput.tsx` — luôn 24 giờ, không SA/CH; gõ thẳng có mặt nạ `HH:MM` ("1830" → 18:30, "9" → 09, giờ > 23 / phút > 59 bị chặn ngay), sai → viền đỏ + "Giờ 00–23, phút 00–59 (vd 18:30)"; nút đồng hồ mở **trống quay kiểu iOS** (2 cột Giờ 24 / Phút 60, `scroll-snap`, vuốt/lăn/bấm, phím mũi tên/PageUp/Home/End, `listbox`/`option`) — `Sheet` trên mobile, hộp nhỏ trên desktop; "Xóa giờ" + "Xong". Logic thuần ở `lib/time.ts`. Thay mọi `<input type="time">` (hoạt động, đặt chỗ, xem trước nhập) |
| `MoneyInput` | mọi ô tiền | ✅ UI-3: `src/components/MoneyInput.tsx` — gõ `50k`, `1tr5`, `2m`, `1.500.000` → "= 1.500.000đ" ngay dưới ô (`readMoney` trong `lib/money.ts` = `parseVnd` + trần 10¹²; `positive` coi 0đ là sai); `inputMode="decimal"`, `aria-invalid` + `aria-describedby`. Dùng ở ghi chi, ngân sách chuyến, giá đặt chỗ |

**Trạng thái:** ✅ `Toast` (`src/store/toast.ts` — `showToast(message, undo?)`, một toast một lúc, tự ẩn 5 s; `src/components/Toaster.tsx` gắn trong `App`), ✅ `EmptyState`, ✅ `DateInput`, ✅ speed dial dùng chung (`src/components/SpeedDial.tsx`, UI-6 — thay các class `FAB_*` cũ), ✅ UI-3: `Button`, `Chip` (`src/components/Chip.tsx`, tông brand/slate/amber/emerald/red, luôn có chữ), `MoneyInput`; ✅ UI-4: `Sheet` (chỉ trang nhập dùng, nên nằm trong chunk lazy `import-*`). Các form cũ (hoạt động, ngày, nhập) vẫn dùng chuỗi `btnPrimary`… — đổi dần khi đụng tới, không đổi hàng loạt.

---

## 3. Lớp 1 — Cửa ngõ

### 3.1. Đăng nhập / Tạo tài khoản / Quên mật khẩu

**Hiện tại (sau đổi tên 12/12/2026, `src/features/auth/LoginPage.tsx`):** ảnh bàn làm việc với sổ kế hoạch + icon sổ tay (`NotebookPen`) + "Sổ Tay Chuyến Đi" + câu "Lên kế hoạch, theo dõi hành trình, mọi thứ cho chuyến đi nằm trong một nơi." + 3 chip "Lịch trình theo ngày · Chi tiêu & tổng kết · Dùng offline · nhập từ Excel, Sheets"; thẻ form với tab gạch chân, placeholder "Nhập tên đăng nhập" / "Nhập mật khẩu", nút mắt, "Quên mật khẩu?" trên nút chính, "Chưa có tài khoản? Đăng ký ngay" / "Đã có tài khoản? Đăng nhập", nhãn "Bảo mật & Offline"; lỗi chung một câu (đúng OWASP).

*Trước UI-1:* một thẻ giữa màn, tiêu đề "Lên kế hoạch du lịch", tab dạng nút.

**Đề xuất → trạng thái:**
- ✅ Tên app **"Sổ Tay Chuyến Đi"** (`<title>`, `<meta name="description">`, manifest `name`/`description`, `short_name` "Sổ Tay"); câu mô tả theo mẫu. *(UI-1 đặt "Sổ Tay Hành Trình"; 04/12/2026 đổi thành "Sổ Tay Kế Hoạch"; 12/12/2026 đổi thành "Sổ Tay Chuyến Đi".)*
- ✅ **Biểu tượng (đổi 04/12/2026, phương án A — minh họa):** sổ việc cần làm + bút chì trên ô bo góc gradient teal, file duy nhất `public/icons/brand-mark.svg` (`BrandMark` là `<img>` của file này). Màn đăng nhập dùng **chỉ hình sổ + bút** (`brand-glyph.svg`, sinh từ cùng file) trên **ô kính mờ** pha teal (`bg-brand-300/20 backdrop-blur-md`, viền `white/25`, vệt sáng chéo; 80 px desktop / 64 px mobile) — ô teal đặc trông như dán lên ảnh. Ô đầy đủ dùng cho header danh sách (28 px), favicon, icon PWA và `apple-touch-icon` (iPhone không đọc icon trong manifest) — sinh bằng `scripts/gen-icons.mjs`. Thay icon la bàn / bút / ghim bản đồ.
- ✅ **Nền đăng nhập CSS thuần (đổi sau phase-8, chủ duyệt mockup `mockup/login-css-art.html`):** cảnh bàn làm việc dựng hoàn toàn bằng CSS (gradient, chấm bi, pseudo-elements — sổ mở, bút chì, cà phê, bản đồ, note, vé, cây) trong `src/index.css` (`.login-scene` + `.login-veil`), **không còn một file ảnh nền nào** — `login-planner.webp` đã xóa, app không còn ngoại lệ nhị phân nào ngoài icon PWA. Nền **full-bleed toàn màn trên cả hai bố cục** (trải qua cả vùng form, hết bố cục chia-đôi có panel ảnh riêng), phủ `login-veil` tối đồng nhất giữ tương phản chữ trắng/chip kính tối; thẻ form `bg-white/94 backdrop-blur`. Vật cảnh co/dời theo breakpoint lg. Bản lịch sử: ảnh planner.webp (04/12/2026) và ảnh Hà Giang trước đó đều đã xóa.
- ✅ **Chốt (chủ dự án duyệt mẫu, GĐ 6):** bố cục 2 cột — trái là **ảnh phong cảnh** (Hà Giang Loop, Pexels, tác giả maxed. RAW, giấy phép Pexels: dùng trong app được, không bắt buộc ghi nguồn — vẫn ghi ở góc ảnh) phủ lớp tối để chữ trắng đọc rõ, icon la bàn, tên "Sổ Tay Hành Trình", câu mô tả, 3 chip "Lịch trình & Bản đồ · Chi tiêu nhanh VND · Hoạt động Offline"; phải là thẻ form trên nền `paper`, tab gạch chân `brand`, nhãn "Bảo mật & Offline" ở mép dưới thẻ. Mobile (✅ issue #16, phương án A): ảnh **phủ toàn màn** (cố định phía sau, lớp tối dần xuống dưới), trên ảnh là tên app nhỏ, thẻ form trắng mờ (`bg-white/95 backdrop-blur`) với nhãn "Bảo mật & Offline" **gắn nửa chìm ở mép dưới thẻ** như desktop (không thả thành chip thứ 4), dưới thẻ 3 chip tính năng như chú thích (2 + 1 căn giữa, nền kính tối `bg-black/45` + `backdrop-blur-md` để đọc được trên nền rừng, đáy ảnh tối hơn `to-black/70`), ghi nguồn ảnh nhỏ ở góc phải dưới; 390×844 vừa một màn, 360×640 cuộn nhẹ. Desktop không đổi. Bố cục chọn bằng `useMediaQuery(LG_QUERY)` — chỉ một bố cục trong DOM. Ảnh tự host `public/img/login-ha-giang.webp` (720×960, ~149 KB), `alt=""` (trang trí), **không** vào precache, nền gradient `brand` là dự phòng khi không tải được. Chỉ màn đăng nhập có ảnh — các màn khác giữ tối giản. Trường đăng nhập chỉ là **tên đăng nhập** (không email — app không lưu email).
- **Lưu ý khi đổi tên PWA** (`name` "Sổ Tay Chuyến Đi", `short_name` "Sổ Tay", `theme_color` `#176b70`, `background_color` `#fdf8ef`, icon teal): máy đã cài app **không** đổi tên/icon ngay — Android cập nhật manifest sau khi service worker mới chạy và trình duyệt kiểm lại (có thể vài giờ đến vài ngày), iOS chỉ đổi khi gỡ và **cài lại** từ Safari. Ghi vào nghiệm thu: kiểm trên một máy cài mới; máy cũ chấp nhận tên cũ tới khi cập nhật/cài lại.
- ✅ Bàn phím đúng: username `autocapitalize="none" autocomplete="username"`, mật khẩu `autocomplete="current-password"` / `new-password` (đã có từ trước, giữ nguyên); ô nhập `text-base` (iOS không tự phóng to).
- ✅ Bị khóa tạm (429): "Thử quá nhiều lần — tạm khóa khoảng 15 phút, thử lại sau." (`src/store/auth.ts`).
- ✅ (polish v0.7, T3 + issue #17) Tạo tài khoản / Đặt lại: đếm ký tự dưới ô mật khẩu "7/12" → "12/12 ✓" (trên 12: "15 ký tự ✓"); luật duy nhất ≥ 12 ký tự (không ép hoa/số/ký hiệu). Bấm nút mới kiểm (`lib/authValidation.ts`): lỗi hiện **dưới đúng ô** ("Còn thiếu 5 ký tự (tối thiểu 12).", tên đăng nhập 3–32 ký tự chữ không dấu (hoa hoặc thường), số và . _ -, **phân biệt chữ hoa/thường** (issue #34 — ô tên đăng nhập ghi rõ ở cả Đăng nhập lẫn Tạo tài khoản)), focus ô sai đầu tiên; lỗi 400 của máy chủ (không nói ô nào) cũng được gán về ô sai. Nút chính không bị khóa vì form chưa hợp lệ — bấm là biết thiếu gì.
- ✅ Quên mật khẩu: "Mã khôi phục do người quản lý app giữ — nếu bạn không có, nhờ họ đặt lại mật khẩu giúp."

### 3.2. Trạng thái trước khi vào app

| Tình huống | Hiện tại | Đề xuất |
| :--- | :--- | :--- |
| Mở app khi mất mạng, có phiên cache | vào chế độ offline với dữ liệu local + ✅ dải offline (UI-1) | giữ |
| Máy chủ lỗi | ✅ v0.7 (T4): màn riêng; có tài khoản trên máy → nút chính **"Mở dữ liệu trên máy"** (vào app với dữ liệu local, đồng bộ tự thử lại) + "Thử lại"; không có → chỉ "Thử lại" | — |
| Đang tải lần đầu | ✅ v0.7 (T4): skeleton danh sách chuyến (`StartSkeleton` — thanh đầu + 3 thẻ xám, `aria-busy`, nhấp nháy chỉ khi không giảm chuyển động) | — |
| Phiên hết hạn (401) khi đang dùng | ✅ v0.7 (T4): về màn đăng nhập, giữ dữ liệu chờ đồng bộ, trên tab có dòng vàng "Phiên đăng nhập hết hạn — thay đổi chưa đồng bộ vẫn còn, đăng nhập lại để gửi lên." (chỉ khi hết hạn giữa chừng — lần đầu mở app không có) | — |
| Cài PWA | ✅ UI-1: `src/components/InstallHint.tsx` ở đầu trang danh sách — đúng đề xuất bên phải, ẩn khi đã cài (`display-mode: standalone`) | sau lần mở thứ 2 trên mobile: thẻ nhỏ "Thêm vào màn hình chính để mở nhanh và dùng offline" (Android: `beforeinstallprompt`; iOS: hướng dẫn Chia sẻ → Thêm vào MH chính), đóng vĩnh viễn được |

---

## 4. Lớp 2 — Danh sách chuyến & khởi tạo

**Hiện tại (sau UI-1, `src/features/trips/TripsPage.tsx`) — ✅ đề xuất dưới đã làm:** header dính "Sổ Tay Chuyến Đi" + `SyncStatus` + avatar; nhóm **Đang đi** (thẻ viền `brand`: Ngày N/M, "Tiếp theo HH:MM · tên" — hoạt động `planned` đầu tiên chưa qua giờ, "Đã chi", nút "Xem lịch hôm nay →" (#12)), **Sắp tới** (dải màu mảnh, "còn N ngày", số hoạt động, hành lý x/y, dự kiến), **Đã qua** (thu gọn, bấm mở; "Đã chi"); menu ⋯ mỗi thẻ (Đổi tên/đổi ngày · Nhân bản — có Hoàn tác · Xuất JSON · Xóa). Nhân bản (#72) luôn mở hộp "Nhân bản “…”": chọn **Ngày bắt đầu / Ngày kết thúc** của bản sao (mặc định như chuyến gốc; đổi ngày bắt đầu thì ngày kết thúc đi theo, giữ độ dài đang đặt; rút ngắn thì bỏ các ngày ngoài khoảng mới). Chỉ khi chuyến có khoản ghi chi gắn đặt chỗ mới có 2 chế độ, mặc định "Chỉ lấy làm mẫu" (đặt chỗ giữ giá dự kiến, không chép khoản chi); chế độ còn lại chép thêm đúng các khoản gắn đặt chỗ. Khi ngày bắt đầu đổi và chuyến có đặt chỗ: ô chọn "Dời cả đặt chỗ (và khoản chi, nếu giữ) N ngày", mặc định tắt — tắt thì chỉ lịch trình dời, đặt chỗ giữ ngày thật. Trước khi nhân bản có một bước cảnh báo (Quay lại / Nhân bản) khi: ngày bắt đầu đổi mà chuyến có đặt chỗ, ngày bị bỏ có hoạt động, đặt chỗ hoặc khoản chi được chép nằm ngoài khoảng mới, hoặc hoạt động trùng tên đặt chỗ sẽ nằm khác ngày với đặt chỗ đó. Mã đặt chỗ không bao giờ được chép. Thẻ đặt chỗ có giá hiện "Chưa ghi chi · Ghi chi" hoặc "Đã ghi chi" (bấm mở khoản chi); rỗng dùng `EmptyState` với 2 nút Tạo / Nhập từ Google Sheet / Excel. (FAB "+ Chi tiêu" khi có chuyến đang đi đã bỏ ở UI-6 — ghi chi tiêu qua speed dial trong chuyến.) Hộp xóa ghi rõ "bị xóa trên mọi thiết bị".

*Trước UI-1:* lưới thẻ có ảnh gradient, chip Sắp tới / Đang đi, 4 icon trên mỗi thẻ, banner "Đang trong chuyến".

**Thiết kế:**

```
Kế hoạch của tôi                     [Nhập] [+ Tạo]
┌─ ĐANG ĐI ─────────────────────────────────────┐
│ Quy Nhơn 3N2Đ · Ngày 2/3 · Chủ nhật 09/08      │
│ Tiếp theo 14:00 Eo Gió                         │
│ [ Xem lịch hôm nay → ]               Đã chi 3,2tr  │   thẻ nổi bật, nút to
└────────────────────────────────────────────────┘
SẮP TỚI
  Đà Lạt · 16/01 – 18/01/2027 · còn 47 ngày · hành lý 8/20
ĐÃ QUA (thu gọn)
  Phú Yên · 04/2026 · 5,4tr
```

- **Nhóm theo pha** (dùng `getTripPhase` sẵn có): Đang đi (thẻ nổi bật + lối tắt "Xem lịch hôm nay"), Sắp tới (đếm ngược, tiến độ hành lý), Đã qua (thu gọn, tổng chi).
- Mỗi thẻ: tên · khoảng ngày `dd/mm` · một con số hữu ích nhất theo pha (còn N ngày / ngày N của M / tổng chi). Hành động phụ (sửa, nhân bản, xuất, xóa) vào menu ⋯ của thẻ — không 4 icon trên mỗi thẻ.
- **Trạng thái rỗng** có 2 lối như nhau: "Tạo chuyến đi" và "Nhập từ Google Sheet / Excel" (người mới thường đã có plan ở Sheet — đúng mục tiêu GĐ 5 "dưới 2 phút").
- Xóa chuyến: giữ hỏi xác nhận (không đảo ngược được qua sync) và ghi rõ tên chuyến trong hộp thoại.

---

## 5. Lớp 3 — Không gian chuyến đi

### 5.1. Hôm nay (màn quan trọng nhất)

**Hiện tại (sau UI-2 + revision phase-8, `src/features/today/TodayView.tsx`):** theo pha — *revision phase-8: hero "đang đi" = khối amber `accent` (màu "lúc này", thay nền brand), nút **Đã đi** = aqua primary, thẻ "đã kết thúc" phẳng `brand-800` với cột số Đã đi sage-300 / Chưa đi accent-300 (thay gradient slate bị cấm)*; — *trước*: đếm ngược, đặt chỗ sắp tới, tiến độ hành lý, xem trước ngày 1 (giữ nguyên); *sau*: tóm tắt + link báo cáo (giữ nguyên); *đang đi* — ✅ làm theo thiết kế dưới:
- Dải đầu (nền `brand`): Ngày N/M · thứ ngày · số hoạt động đã đi · đã chi hôm nay.
- ✅ Thẻ **"Tiếp theo"** (`pickNext` trong `lib/todayLogic.ts`): đang diễn ra → sắp tới theo giờ → không giờ ("Trong ngày") → còn trễ; nhãn Đang diễn ra / Tiếp theo / Trong ngày / Chưa đánh dấu; giờ `text-3xl tabular-nums` + "(còn X phút)"; tên, địa điểm (hoặc "Có link Google Maps"), ghi chú 2 dòng; hàng nút cao 48 px ở **đáy thẻ**, một thứ tự khắp màn: **Chỉ đường → Đã đi → Bỏ qua** — *UI-5 chốt hierarchy: một nút chính duy nhất là **Đã đi** (sage đặc, flex-1 — hành động lõi trong app), Chỉ đường hạ outline brand vì chỉ mở app ngoài (place → `directionsUrl`; chưa có tọa độ nhưng có link Google Maps, kể cả `maps.app.goo.gl` → mở link), Bỏ qua ghost trung tính; nhãn `whitespace-nowrap` không rớt dòng ở 360 px*; dưới cùng "Ghi chi phí cho …".
- ✅ Đã đi / Bỏ qua → đổi ngay + toast "Đã đi: <tên> · Hoàn tác" (cả ở thẻ Tiếp theo lẫn danh sách).
- ✅ "Còn lại hôm nay (N)" xếp theo giờ (`todayOrder`, không giờ xếp sau, nhãn "Trong ngày"); "Đã xong (N)" thu gọn, bấm mở. *UI-5 (F23): chip giờ đầu mỗi dòng luôn trung tính `bg-slate-100`/`text-slate-600` — trước tô theo màu danh mục nhưng không chú thích nên đọc nhầm thành trạng thái; giờ tự nó là thông tin, màu không mang nghĩa. Hàng nút danh sách cùng thứ tự + hierarchy như thẻ Tiếp theo (F8).*
- ✅ Hết việc: một dòng "✓ Xong ngày N — ngày mai bắt đầu HH:MM <tên> · Đã chi hôm nay …" (ngày cuối: "đây là ngày cuối của chuyến").

**Thiết kế (pha đang đi):**

```
Chủ nhật 09/08 · Ngày 2/3                   ☁ Offline
┌ TIẾP THEO ────────────────────────────────────┐
│ 14:00  (còn 25 phút)                 Tham quan │
│ Eo Gió                                         │
│ 📍 Eo Gió, Nhơn Lý · 🔗 Google Maps            │
│ [  Chỉ đường  ]   [ Đã đi ✓ ]   [ Bỏ qua ]     │  nút cao 48px, ở nửa dưới thẻ
└────────────────────────────────────────────────┘
Đặt chỗ hôm nay: ✈ 18:30 QN → SG · mã ABC123 [Chép]
Còn lại hôm nay (3)  — danh sách gọn, bấm để làm "tiếp theo"
Đã chi hôm nay 450.000đ · [+ Ghi chi phí cho Eo Gió]
```

- Thẻ "Tiếp theo" là trung tâm, nút hành động nằm **trong nửa dưới thẻ** (gần ngón cái), "Đã đi" → toast "Đã đánh dấu · Hoàn tác" thay vì đổi trang im lặng.
- Hoạt động không có giờ: xếp sau các mốc có giờ, ghi "Trong ngày".
- Ghi chi phí từ hoạt động: điền sẵn loại + liên kết (ROADMAP GĐ 3 còn mở mục này từ thẻ hoạt động — làm chung ở đây).
- Link rút gọn chưa có tọa độ (từ nhập GĐ 5): nút Chỉ đường mở link đó — vẫn 1 chạm.
- Chuyến hết hoạt động trong ngày: "Xong ngày 2 🎉 — Ngày mai bắt đầu 07:30 Ăn sáng" + tổng chi hôm nay. (Không confetti, chỉ một dòng.)

### 5.2. Lịch trình — Thẻ / Bảng / Bản đồ / Kéo thả

**Hiện tại (sau UI-2):** thanh ngày (DayTabs: thứ + số HĐ + `Ngày N · dd/mm`), tiêu đề ngày (sửa tên, chi phí dự kiến), chuyển Thẻ ↔ Bảng, Sắp xếp theo giờ, Lộ trình cả ngày; mobile có công tắc Lịch trình ↔ Bản đồ, desktop 2 cột; kéo thả trong ngày và thả lên tab ngày khác (chỉ từ tay kéo); bản đồ chỉ tải khi mở (≈300 KB). Code bản đồ **không đổi** ở UI-2.

**Đề xuất → trạng thái:**
- ✅ Thanh ngày: ngày hôm nay có chấm `brand` (trắng khi đang chọn); tự cuộn tới ngày đang chọn (giữa); ngày rỗng ghi "Trống" mờ.
- Mobile: **giữ công tắc Lịch trình ↔ Bản đồ hiện tại làm mặc định** (bản đồ chỉ tải khi mở, không chiếm màn danh sách). Bản đồ thu gọn đặt phía trên danh sách **không** làm trong các đợt UI: canvas MapLibre nuốt thao tác vuốt dọc khi ngón tay chạm trúng, và tốn pin/GPU khi cuộn liên tục. Chỉ là thử nghiệm riêng (ngoài kế hoạch), cần test máy thật trước khi xét lại.
- ✅ Thay vào đó, ở chế độ Lịch trình trên mobile: một dòng "3/4 điểm trên bản đồ · 1 chưa có tọa độ · Xem bản đồ →" (cao 44 px) — vào bản đồ một chạm mà không nhúng canvas.
- ✅ Thẻ hoạt động: tay kéo `⋮⋮` 44×44 px bên trái, chỉ kéo được từ tay kéo; trên thẻ: giờ · loại · tên · địa điểm 1 dòng · chi phí; ghi chú/nhật ký **1 dòng**, "Xem thêm" mở hết; thêm nút **"Chi phí"** (mở "Ghi chi tiêu" điền sẵn loại + liên kết hoạt động).
- ✅ Ngày trống: `EmptyState` "Chưa có hoạt động nào trong ngày này" + [Thêm hoạt động] + [Nhập vào ngày này] (hộp nhập mở với ô "Gán ngày" điền sẵn ngày đó — prop `defaultDate`); nút "Thêm hoạt động" viền đứt ẩn để không trùng.
- ✅ (polish v0.7, T1) Bảng (desktop): `table-fixed` + `colgroup` như bảng Xem trước GĐ 5, cột "Hoạt động" rộng nhất, chữ dài xuống dòng; 1280/1440 px không cuộn ngang, hẹp hơn 56rem thì cuộn trong khung bảng.
- ✅ (polish v0.7, B5 + issue #20) Thẻ hoạt động dưới `sm`: nút chỉ icon + `aria-label`/`title` (vùng chạm 44 px), chi phí lên dòng đầu — 360 px không rớt dòng; "Xem thêm" **chỉ hiện khi ghi chú thật sự bị cắt** (đo bằng `ResizeObserver`); dòng tóm tắt bản đồ rút gọn "N/M điểm · X chưa tọa độ" một dòng (tên đầy đủ ở `aria-label`).
- ✅ (PR #96, #95) Dời ghim địa điểm: kéo ghim hoặc bấm bản đồ. Điểm chỉ do bấm bản đồ (`pin: 'click'`) được đặt lại, địa chỉ theo điểm mới; địa điểm có tên / link giữ tên, địa chỉ, link và ghi `pin: 'moved'` + ghi chú vàng. Giới hạn: điểm bấm bản đồ lưu **trước** bản này không có `pin`, nên được coi là địa điểm có tên (địa chỉ không đổi theo, hiện ghi chú) — không phân biệt được với địa điểm tìm được mang tên trùng tên hoạt động.
- ✅ Hoạt động không tọa độ: dưới bản đồ (và chú thích) liệt kê "N điểm chưa có trên bản đồ" + [Mở link] (nếu có link) + [Tìm tọa độ] (mở form hoạt động có ô tìm địa điểm). Bản đồ giữ nguyên style Việt Nam (bỏ ranh giới tranh chấp, nhãn tiếng Việt, Hoàng Sa / Trường Sa (Việt Nam)) — **mọi thay đổi style bản đồ phải kiểm lại vùng Biển Đông bằng ảnh chụp** trước khi merge (UI-2 không đổi code bản đồ).

### 5.3. Đặt chỗ

**Hiện tại (sau UI-3, `src/features/bookings/BookingsView.tsx`) — ✅ đề xuất dưới đã làm:** nhóm **Sắp tới (N)** / **Đã qua (N)** theo giờ Việt Nam (`splitBookings` + `nowInVietnamLocal`; xong = giờ kết thúc, hoặc giờ bắt đầu nếu không có; khách sạn đang ở vẫn là Sắp tới; Đã qua thu gọn, mở sẵn khi không còn gì sắp tới). Mỗi đặt chỗ là **cuống vé**: loại + tên, giờ đi `text-2xl tabular-nums` → giờ đến ("cùng ngày" hoặc thứ + ngày), khách sạn "Nhận phòng 14:00 · Trả 12:00" + "Chủ nhật 29/11 → Thứ 3 01/12 · 2 đêm"; đường xé nét đứt, **mã đặt chỗ `font-mono` cỡ lớn** (`select-all`) + nút **Chép** 44 px — chép xong nút xanh "Đã chép" + `role="status"`, lỗi clipboard → hướng dẫn "bấm giữ vào mã để chọn". Sửa / Xóa 44 px. Rỗng dùng `EmptyState`.

**Thuê xe & chia khoản chi theo ngày** (PR #64, mockup `booking-rental-split`; tên tab vẫn là "Đặt chỗ"):
- Loại thứ 6 **Thuê xe** (`rental`, icon `Car`; lưới loại 3 cột, 6 cột từ `sm`). Form đổi nhãn theo loại (`bookingWords`): "Nhận xe / Trả xe", "Nơi nhận xe", "Mã hợp đồng", "Giá thuê". Thẻ như khách sạn: "Nhận xe 08:00 · Trả 18:00" + "… · 3 ngày" (cùng cách đếm với khoản chi, `bookingDays`). Lịch trình, Hôm nay và bản đồ có hai dòng cố định "Nhận xe" / "Trả xe" như nhận / trả phòng.
- **Chia khoản chi** (`lib/bookingSpread.ts`): khách sạn chia theo **số đêm** (15→18 = 3), thuê xe: có **giờ nhận và giờ trả** → đếm **khối 24 giờ, làm tròn lên**, tối thiểu 1 (15 08:00 → 17 08:00 = 2, → 17 10:00 = 3 — quyết định #7); thiếu giờ → **số ngày dùng, tính cả ngày nhận và ngày trả** (15→17 = 3); vé xe / máy bay / tàu / Khác không chia. Dưới ô giá có dòng "Chia 3 ngày (15/01–17/01) · 130k/ngày". Chia không chẵn → phần dư vào ngày cuối. Tối đa 60 ngày.
- **Hình thức thanh toán của đặt chỗ (#79):** ô "Thanh toán bằng (tuỳ chọn)" (Tiền mặt / Chuyển khoản / Thẻ, `aria-pressed`) chỉ hiện khi đặt chỗ có giá lớn hơn 0, mặc định chưa chọn. Ghi chi dùng hình thức của đặt chỗ, không có thì dùng lần ghi tay gần nhất. Toast "Đã ghi chi … · Thẻ" có nút "Sửa" mở đúng khoản chi đó và đóng toast — "Hoàn tác" của nó sẽ xóa luôn khoản vừa sửa; focus về tab đang chọn khi đóng form (cả ba chỗ ghi chi: nút trên thẻ, toast thêm đặt chỗ ở tab Đặt chỗ và ở nút +). Đổi hình thức đặt chỗ đổi theo khoản chi chỉ khi khoản chi vẫn giữ hình thức cũ; không đổi theo (đặt chỗ trước đó chưa có hình thức, hoặc khoản chi đã sửa tay) thì toast nói rõ "Khoản chi X vẫn ghi Tiền mặt" kèm nút "Đổi sang Thẻ" (một chạm áp dụng, chỉ khi khoản chi vẫn giữ hình thức đó; có Hoàn tác). Lưu form sửa mà không đổi hình thức thì không ghi đè hình thức "nhớ lần trước". Bản dữ liệu 2 (`DATA_VERSION`; nay là 3 — `Place.pin`, PR #96): máy bản cũ phải cập nhật để đồng bộ.
- "Ghi chi" vẫn bấm tay; khoản chi tạo ra là **một khoản** (ngày nhận) có `spreadDays`. Khoản đã liên kết **đi theo đặt chỗ**: sửa giá / ngày / loại → khoản chi cập nhật **từng ô, chỉ khi ô đó vẫn là giá trị cũ của đặt chỗ** (số tiền / ngày / danh mục / số ngày chia đã sửa tay thì giữ nguyên — nếu vì thế khoản chi không đổi gì, toast "Khoản chi X giữ nguyên phần bạn đã tự sửa"; dòng gợi ý chia ở form sửa đặt chỗ cũng đọc số sẽ lưu thật); sửa tên / mã / ghi chú / địa điểm thì không đụng số tiền — đổi tên chỉ đổi ghi chú khoản chi nếu nó vẫn là tên cũ; form chi tiêu báo trước khoản đi theo đặt chỗ), toast "Đã cập nhật khoản chi 390.000đ → 520.000đ · chia 4 ngày" + Hoàn tác cả hai; xóa đặt chỗ → **giữ khoản chi** (quyết định #6 C: tiền có thể đã trả thật), bỏ liên kết, vẫn là khoản **cố định**; toast "Đã xóa “X”. Khoản chi Y vẫn giữ" (xóa liền nhiều: "Đã xóa N đặt chỗ. N khoản chi Y vẫn giữ") có "Hoàn tác" (trả đặt chỗ và nối lại liên kết, giữ ô đã sửa tay; cả khi đặt chỗ đã quay lại qua đồng bộ) và "Xóa luôn" (xóa các khoản còn chưa nối lại, rồi toast "Đã xóa “X” và khoản chi Y" + Hoàn tác đưa về cả đặt chỗ lẫn khoản chi — danh sách chi đầy thì báo khoản không khôi phục được); bỏ giá → giữ khoản chi, bỏ liên kết (cả khoản trùng liên kết, nếu có — Hoàn tác nối lại tất cả), toast "Đã bỏ giá. Khoản chi Y vẫn giữ" (nhiều khoản: "N khoản chi Y" — Y là tổng) có "Hoàn tác" (trả lại giá và liên kết) và "Xóa luôn" (xóa **mọi** khoản vừa bị bỏ liên kết mà chưa nối lại, rồi toast "Đã bỏ giá và xóa khoản chi Y" + Hoàn tác đưa về tất cả khoản chi, giá và liên kết). Hoàn tác một lần sửa đã **thêm** giá cho đặt chỗ chưa có giá không cắt liên kết. Hoàn tác sau khi sửa đặt chỗ trả lại các ô khoản chi mà lần sửa đã đổi, không xóa sửa tay làm sau đó, và từ chối (có toast) nếu đặt chỗ đã được sửa tiếp. Đơn vị (quyết định #8, một hàm `spreadUnitOf`, dùng ở chip danh sách, toast, form chi tiêu, gợi ý form đặt chỗ): khoản liên kết theo **loại đặt chỗ** (khách sạn → "đêm", còn lại "ngày"); khoản không liên kết theo danh mục (Lưu trú → "đêm"); dòng gợi ý chia ở form đặt chỗ chỉ hiện khi thêm mới ("Khi ghi chi, sẽ chia …" — chưa có khoản chi nào) hoặc đặt chỗ đã ghi chi. Hạn chế đã biết: khoản chi khách sạn ghi **trước** bản này không có `spreadDays` nên vẫn tính cả vào ngày nhận phòng — đặt "Chia đều cho N ngày" trong form chi tiêu, hoặc sửa ngày của đặt chỗ (khoản thiếu `spreadDays` được coi là chưa sửa tay nên nhận số ngày chia mới).
- Máy chạy bản cũ gặp loại chưa biết → hiện như "Khác" (`knownType`, PR #67) thay vì lỗi trắng.

*Trước UI-3:* một danh sách theo thứ tự nhập, mã là chip nhỏ.

**Đề xuất:** nhóm "Sắp tới" / "Đã qua"; thẻ vé dạng **cuống vé**: giờ đi lớn → giờ đến, mã đặt chỗ to `font-mono` + Chép (đưa nhân viên xem); khách sạn ghi "Nhận phòng 14:00 · Trả 12:00". Đặt chỗ trong 24 giờ tới cũng hiện ở Hôm nay (đã có) với đếm ngược.

### 5.4. Chi tiêu & Báo cáo

**Hiện tại (sau UI-3) — ✅ đề xuất dưới đã làm:**
- Đầu tab (`BudgetReport.tsx`) — **thẻ trắng viền mảnh** (phase-8 revision, thay khối brand đậm): nhãn caps "ĐÃ CHI / NGÂN SÁCH", **Đã chi** hero `text-3xl tabular-nums` + `/ ngân sách`, **Còn lại Xđ cỡ vừa ngay dưới hero** (brand-700; vượt → hero đỏ + "Đã vượt Xđ" đỏ đậm — F13 sửa đổi đã chốt, xem plan UI-6) · **Hôm nay** caption mờ (ghi "Ngoài ngày chuyến đi" khi không thuộc chuyến) + **thanh phân bổ nhiều đoạn theo danh mục** trên track aqua nhạt + legend chấm màu + tên + số tiền. Thêm khoản = **speed dial → "+ Chi tiêu"** (UI-6; nút inline dưới thẻ đã bỏ vì trùng) **và nút viền nét đứt "Ghi chi tiêu" ở cuối danh sách** (quyết định chủ dự án, review vòng 5 — cùng kiểu "+ Thêm hoạt động" cuối ngày; hiện khi đã có khoản chi, kể cả lúc dial bị ẩn do xung đột đồng bộ); hàng khoản chi mở đầu bằng **ô icon danh mục** nền tint (thay chip chữ), meta một dòng "Danh mục · Thanh toán"; lọc bằng **3 nhóm chip xuống dòng** (Danh mục / Thanh toán / Ngày, `aria-pressed`, bấm lại chip đang chọn để gỡ) thay 3 `<select>`. Biểu đồ "Theo ngày" và so sánh dự kiến theo danh mục **đã bỏ** (PR #64): chi tiêu ghi theo lịch trình nên báo cáo dùng **một ngân sách tổng**, không đoán dự kiến cho từng ngày / danh mục.
- "Xem báo cáo" / "Thu gọn báo cáo" (`aria-expanded`) mở báo cáo: sao chép tóm tắt, CSV; thẻ **"Tổng quan chi tiêu"** (PR #64, mockup v9) — hai ô (công thức bên dưới), rồi **Theo danh mục · cả chuyến**, rồi **Theo danh mục · mỗi ngày** (mới nhất trước; mỗi ngày một dòng gọn = tổng + thanh cơ cấu, chạm để mở các danh mục; đang đi thì hôm nay mở sẵn; quá 5 ngày ẩn sau "Xem thêm N ngày"); theo hình thức thanh toán; top 5. Mở sẵn khi chuyến đã qua — theo đồng hồ, nên trang để mở qua ngày cuối cũng tự mở; người dùng bấm mở/thu gọn thì giữ theo lựa chọn đó; chỉ hiện khi đã có khoản chi.
- **Ba nhóm chi tiêu** (`lib/expenseGroups.ts`, mockup expense-groups đã duyệt): mỗi khoản thuộc đúng một nhóm, xét theo thứ tự — **Cố định** (cờ `Expense.fixed`; không có cờ thì = đang liên kết đặt chỗ — khoản ghi trước bản này), **Ngoài kế hoạch** (không cố định, ngày **của khoản** trước ngày đi / sau ngày về), **Phát sinh** (còn lại). Ba tổng luôn cộng lại bằng "Đã chi". "Ghi chi" từ đặt chỗ lưu `fixed: true`; bỏ giá / xóa đặt chỗ giữ cờ. Form chi tiêu có ô tick **"Khoản cố định"** (cả nhãn bấm được, ≥ 44 px; từ Đặt chỗ tick sẵn; chữ phụ "Không tính vào “Phát sinh mỗi ngày”." + nhóm sẽ thuộc nếu không tick). Thẻ "Tổng quan chi tiêu" có hàng **3 nút nhóm** ("Cố định" ghim · "Phát sinh" · "Ngoài KH" cảnh báo; tên đọc đầy đủ + số tiền; `aria-pressed`; ≥ 44 px) bật / tắt lọc **"Nhóm"** của danh sách (hàng chip lọc thứ 3). Dòng khoản cố định có chip **"Cố định"** + icon ghim. Thẻ trên cùng không đổi. Khối gom khoản theo **ngày** ngoài khoảng chuyến (#69), chip ở tiêu đề ngày (#61, cả ở "Theo danh mục · mỗi ngày") và dòng "X trong chuyến · Y …" đổi tên thành **"Ngoài ngày chuyến đi"** (review PR #70): chúng xếp theo ngày, gồm cả khoản cố định, nên không dùng chung tên với nhóm "Ngoài kế hoạch". "Xem" một khoản nằm trong ngày / khối đang thu gọn thì mở ngày / khối đó một lần.
- **Công thức hai ô của "Tổng quan chi tiêu"** (`budgetStats`, một chỗ duy nhất; đừng "sửa ngược" — có test bảng trường hợp):
  - *Phát sinh mỗi ngày* (đang đi) = phần **đã chia** của các khoản **Phát sinh** ghi **trước hôm nay** ÷ số ngày của chuyến **đã kết thúc** trước hôm nay (cố định và ngoài kế hoạch không vào). **Hôm nay không bao giờ vào mẫu số**, kể cả đã nhập khoản chi → số đứng yên cả ngày (không tụt lúc 0 giờ, không nhảy khi nhập khoản đầu). Chưa có ngày nào kết thúc → "—". Khoản phát sinh ghi cho ngày sau hôm nay không vào, có ghi chú "chưa tính Xđ của các ngày sau". Không còn ghi chú "ngân sách ~X/ngày" (ngân sách gồm cả tiền cố định nên không so được).
  - *Phát sinh mỗi ngày* (hết chuyến) = phần **đã chia** của các khoản **Phát sinh** rơi vào **các ngày của chuyến** ÷ số ngày của chuyến, ghi chú "X ÷ N ngày"; phần chia sau ngày về không tính, ghi chú thêm "· không tính Y chia sau ngày về" (review PR #70 — giống "các ngày sau" lúc đang đi, không nhảy số ngày sau chuyến).
  - *Từ nay mỗi ngày được tiêu* (đang đi, có ngân sách) = (ngân sách − **tất cả** đã chi, kể cả cố định và khoản ghi ngày sau) ÷ số ngày còn lại **tính cả hôm nay**. Còn 1 ngày → "Hôm nay còn được tiêu ~X" (không "/ngày"); âm → "Đã vượt · vượt ngân sách X" (chữ + đỏ đậm, không số âm); bằng 0 → "0đ · đã dùng hết ngân sách". Trước chuyến: *Mỗi ngày được tiêu* = (ngân sách − đã ghi) ÷ số ngày của chuyến, ghi chú "còn X ÷ N ngày · từ dd/mm" (âm / 0 như trên); hết chuyến: *So với ngân sách* so trung bình với **(ngân sách − cố định − ngoài kế hoạch) ÷ số ngày** — "thấp hơn / cao hơn ~X mỗi ngày"; phần đó ≤ 0 → "0đ/ngày · cố định và ngoài kế hoạch đã dùng hết ngân sách". Không ngân sách: ô này chỉ ghi tiến độ / độ dài chuyến.
  - Nút (i) giải thích ba nhóm và hai ô theo từng giai đoạn, cuối có mẹo "Bấm từng nhóm để xem các khoản của nhóm đó. Đổi nhóm: …".
  - Số ngày của chuyến ≥ 1. Tính bằng đồng, chỉ làm tròn khi hiển thị; dấu "~" chỉ cho số phân bổ ước tính (ngân sách/ngày, được tiêu, chênh lệch), không cho số đã chi thật.
- Form ghi chi (`ExpenseForm.tsx`): `MoneyInput` là ô đầu, có focus ngay khi mở (`data-autofocus`, `Dialog` focus sau `showModal` — `autoFocus` của React chạy lúc dialog còn đóng), Enter = lưu; danh mục là lưới nút icon + chữ cao 56 px; nhớ hình thức trả lần trước; nút "Ghi lại" dính đáy sheet; lưu khoản mới → toast "Đã ghi 50.000đ · Hoàn tác" (hoàn tác = xóa khoản vừa ghi). Đo trên Chrome headless: FAB → gõ "50k" → chọn loại → Ghi lại.
- ~~v0.7 (B19) chip loại xuống dòng phụ~~ — UI-6 thay bằng ô icon danh mục cố định, không còn chip chữ nên không còn bài toán co giãn đó.
- **Khoản chia nhiều ngày** (`Expense.spreadDays`, 2–60, tùy chọn — không migration): danh sách vẫn là **sổ các lần trả tiền** (phương án A đã chốt) — một dòng ở ngày trả + chip "Chia 3 đêm · 600k/đêm"; tổng nhóm ngày = tiền đã trả ngày đó (khớp CSV, CSV thêm cột "Chia (ngày/đêm)", rồi cột "Nhóm"; cuối file cách một dòng trống là phần **"TỔNG KẾT (xuất dd/mm/yyyy)"**: tổng đã chi, ngân sách, còn lại, cố định (nhãn "Cố định" — gồm cả khoản tick tay), phát sinh, phát sinh mỗi ngày, ngoài kế hoạch (trước / sau chuyến), theo danh mục, theo thanh toán — số ở cột D, không công thức; "Sao chép tóm tắt" thêm dòng ba nhóm). Còn **Hôm nay** (tab Chi tiêu và màn Hôm nay), **Phát sinh mỗi ngày**, "chưa tính … của các ngày sau" và **Theo danh mục · mỗi ngày** dùng **số đã chia** (`spreadAll`) — mỗi đêm / ngày thuê vào đúng ngày của nó; dưới "Hôm nay" có dòng "gồm 730k chia từ Meek House, Thuê xe AB". Form ghi chi có ô **"Chia đều cho N ngày"** (mặc định 1 = không chia).
- Danh sách: khoản tạo từ nhập lịch trình ("đã thanh toán", GĐ 5) có chip **"từ file"** — trường tùy chọn `Expense.source = 'import'` (thêm vào type + `tripSchema`, không migration; dữ liệu cũ không có trường vẫn hợp lệ — có test worker).

*Trước UI-3:* báo cáo đầy đủ luôn mở ở đầu tab (thẻ gradient brand → indigo), danh mục là nút chữ.

**Đề xuất:**
- Đầu tab chỉ **3 con số** (Đã chi · Còn lại · Hôm nay) + thanh ngân sách; biểu đồ chi tiết thu vào "Xem báo cáo" (mở rộng) — trong chuyến chỉ cần biết còn bao nhiêu.
- Form ghi chi: số tiền là ô đầu tiên, tự focus, bàn phím số; loại là hàng nút icon; nút Lưu ở đáy sheet; sau khi lưu → toast "Đã ghi 50.000đ · Hoàn tác". Mục tiêu đo được: < 10 giây/khoản (ROADMAP GĐ 3).
- Khoản nhập từ file (GĐ 5, "đã thanh toán") có nhãn nhỏ "từ file" để phân biệt với khoản ghi tay.

### 5.5. Hành lý

**Hiện tại (sau UI-3, `ChecklistView.tsx`) — ✅ đề xuất dưới đã làm:** khối "**x/y** đã chuẩn bị" + thanh tiến độ + nút Mẫu **dính đầu** khi cuộn (`top-14`; desktop dưới thanh tab, `Z.stickyBar`); trong mỗi nhóm món đã tick xuống cuối, mờ 60% + gạch ngang; ô tick / xóa vùng chạm 44 px; **ô thêm món dính đáy** — mobile cố định ngay trên thanh tab đáy (`Z.dockedBar`, speed dial nâng lên trên ô — `SpeedDial lifted`, chỉ dưới `lg`; nội dung chừa thêm `pb-24`), desktop sticky cuối danh sách; Enter hoặc "+" thêm rồi giữ focus ở ô tên (giữ nhóm vừa nhập); áp mẫu → "Thêm N món, M món đã có (mẫu “…”)" tại chỗ + toast có **Hoàn tác** (xóa đúng các món vừa thêm, `removeChecklistItems`). Mẫu theo tài khoản, áp = gộp, cache offline như GĐ 4.

*Trước UI-3:* tiến độ và ô thêm nằm đầu danh sách, cuộn đi mất; áp mẫu báo "Đã thêm N món".

**Đề xuất:** tiến độ "8/20" dính đầu tab; món đã tick xuống cuối nhóm và mờ; ô thêm món dính đáy (gõ liên tục, Enter thêm tiếp); "Áp mẫu" báo kết quả "Thêm 6 món, 14 món đã có".

### 5.6. Nhập lịch trình & Xem trước

**Hiện tại (sau UI-4) — ✅ đề xuất dưới đã làm:**
- **Thanh bước** `① Nguồn › ② Cột › ③ Xem trước` (`ImportSteps.tsx`): bước đã qua là nút quay lại, bước hiện tại `aria-current="step"`, bước sau chỉ là chữ. "② Cột" chỉ có với nguồn bảng; dán văn bản / Word / .txt đi thẳng ① → ③ (giữ số của luồng đầy đủ để người dùng thấy đã bỏ qua bước cột). Quay lại ② giữ ánh xạ đã chọn. ✅ v0.7 (B10): quay lại ②/① rồi đi tiếp mà **nguồn + ánh xạ không đổi** → giữ nguyên mọi sửa ở ③ (cả bộ lọc, tùy chọn); đã đổi mà có sửa → hỏi "Bỏ N chỗ đã sửa?" [Hủy · Bỏ và xem trước] — Hủy ở lại bước hiện tại, đặt lại như cũ là lấy lại sửa.
- **Mobile (< `lg`) — thẻ** (`PreviewCards.tsx`): mỗi dòng một thẻ (ô tick 44 px · tên đậm · thứ + `dd/mm/yyyy` · giờ · địa điểm + chip tọa độ (✅ v0.7, B13: chỉ khi có tên địa điểm hoặc link Maps — link trang đặt phòng không hiện "chưa có tọa độ") · chi phí + "đã trả" · loại · chip cảnh báo), 200 thẻ một lần + "Hiện thêm"; bấm thẻ → `Sheet` "Sửa dòng" đủ trường (Tìm tọa độ Photon, link Maps, `MoneyInput`), Lưu áp dụng — ✕ / kéo xuống bỏ nháp. **Desktop giữ bảng** `table-fixed` 80rem như GĐ 5. Hai chế độ dùng chung mảng rows và `onChange(key, patch)` của dialog; ✅ v0.7 (B14): ô Chi phí đang gõ dở trong bảng được ghi khi bảng đổi sang thẻ (qua mốc `lg`); (B17) Sheet "Sửa dòng" đang mở thì giữ thẻ kể cả khi màn rộng ra — đóng Sheet mới đổi sang bảng, nháp không mất. Đo trên EXAMPLE.xlsx ở 390 px: không cuộn ngang.
- **Lọc nhanh** "Tất cả N · Có cảnh báo M · Bỏ chọn K" (`Button` + `aria-pressed`) cho cả thẻ lẫn bảng. ✅ v0.7 (B15): dòng vừa đổi khi đang lọc (tick lại ở "Bỏ chọn", sửa hết cảnh báo ở "Có cảnh báo") **ở lại danh sách tới khi đổi bộ lọc**; số trên nút luôn đúng.
- **Tóm tắt trước khi lưu**, dính đáy dialog cùng nút "Nhập N hoạt động": "Nhập 27 hoạt động vào 3 ngày · 24 khoản chi 5.055.000đ · 2 điểm có tọa độ" (+ "bỏ qua N dòng trùng/đầy ngày") — tính bằng chạy thử chính `applyImport` (`summary.ts`) trên đúng rows/đích/tùy chọn nên khớp tuyệt đối với kết quả ghi; không ghi được thì hiện lý do, nút khóa.
- Giữ nguyên từ GĐ 5: Gán ngày hàng loạt, trùng → bỏ tick, ghi khoản đã trả vào Chi tiêu (nhãn "từ file" từ UI-3), khôi phục JSON, Hoàn tác lần nhập, gộp + nới ngày, "Nhập vào ngày này" (`reanchorRows`). Parser `src/lib/import/` không đổi.

*Trước UI-4:* dialog không có thanh bước; xem trước là bảng 80rem cuộn ngang trên mọi màn; chỉ có câu "Sẽ nhập N / M dòng".

**Đề xuất:**
- **Thanh bước** trên đầu dialog: `① Nguồn ② Cột ③ Xem trước` (biết mình ở đâu, quay lại bước nào).
- **Mobile: xem trước dạng thẻ**, không phải bảng 80rem cuộn ngang. Mỗi dòng một thẻ: ☑ · tên (đậm) · ngày/giờ · địa điểm + trạng thái bản đồ · chi phí + đã trả · cảnh báo; bấm thẻ → sheet sửa đủ trường. Desktop giữ bảng.
- Bộ lọc nhanh trên đầu: "Tất cả 39 · Có cảnh báo 12 · Bỏ chọn 7" — sửa dòng lỗi trước, không phải cuộn tìm.
- Tóm tắt trước khi lưu: "Nhập 30 hoạt động vào 3 ngày · 27 khoản chi 10.713.362đ · 5 điểm có tọa độ".

---

## 6. Trạng thái trống / lỗi / offline — một mẫu cho cả app

| Loại | Mẫu | Ví dụ câu chữ |
| :--- | :--- | :--- |
| Trống lần đầu | icon nhạt + 1 câu + nút chính | "Chưa có đặt chỗ nào · [+ Thêm vé hoặc khách sạn]" |
| Trống do lọc | 1 câu + "Xóa lọc" | "Không có khoản chi nào khớp bộ lọc · [Xóa lọc]" (đã có) |
| Lỗi mạng khi cần mạng | thông báo tại chỗ + Thử lại; không chặn phần còn lại | "Không tìm được địa điểm (mất mạng?) · [Thử lại]" |
| Offline | dải `warn` + badge; tính năng cần mạng bị tắt kèm lý do | nút "Lưu mẫu hành lý" tắt: "Cần mạng để lưu mẫu" |
| Xung đột | banner `danger` có 2 lựa chọn rõ (đã có) | "Giữ bản của tôi" / "Dùng bản trên máy chủ" |
| Lỗi validate | dưới ô, tiếng Việt, cách sửa | "Giờ kết thúc phải sau giờ bắt đầu" |

---

## 7. Khả năng tiếp cận (tối thiểu bắt buộc)

- Mọi nút chỉ có icon phải có `aria-label` tiếng Việt (đã làm phần lớn — giữ khi thêm mới).
- Thứ tự tab hợp lý; dialog bẫy focus và trả focus khi đóng (`<dialog>` gốc đã hỗ trợ); ✅ UI-2: mọi `Dialog` có `aria-labelledby` trỏ tới tiêu đề.
- Không chặn phóng to (`user-scalable` giữ mặc định).
- Toast/badge thay đổi dùng `role="status"` (đọc được bằng TalkBack/VoiceOver).

---

## 8. Danh sách đề xuất theo mức ưu tiên

| # | Đề xuất | Lớp | Vì sao (thực dụng khi đi) | Rủi ro / chi phí |
| :--- | :--- | :--- | :--- | :--- |
| ✅ P1 (UI-1) | Thanh tab đáy + FAB đặt lại (mobile) | Shell | Một tay; tab hiện ở ngoài tầm ngón cái | Đổi bố cục mọi tab — cần kiểm từng tab trên máy thật |
| ✅ P1 (UI-2) | Thẻ "Tiếp theo" + Hoàn tác ở Hôm nay | 3 | Màn dùng nhiều nhất khi đi | Thấp |
| ✅ P1 (UI-1) | Trạng thái đồng bộ bấm được (SyncStatus) + dải offline | Shell | Tin dữ liệu ghi lúc mất sóng | Thấp — dữ liệu hàng đợi đã có |
| ✅ P1 (UI-1, một phần) | Token màu + primitives (EmptyState/Toast xong; Button/Chip/MoneyInput → UI-3) | Nền | Mọi đề xuất sau dựa vào đây; nhất quán | Đụng nhiều file nhưng không đổi hành vi |
| ✅ P2 (UI-1) | Danh sách chuyến nhóm theo pha + lối tắt Đang đi | 2 | Mở app ra là vào việc | Thấp |
| ✅ P2 (UI-4) | Xem trước nhập dạng thẻ trên mobile + lọc cảnh báo | 3 | Bảng 80rem không dùng được trên điện thoại | Trung bình |
| ✅ P2 (UI-2, UI-3) | Chi tiêu: 3 con số + form nhanh hơn + ghi chi từ thẻ hoạt động | 3 | Mục tiêu < 10 giây/khoản | Thấp |
| ✅ P2 (UI-1) | Tên "Sổ Tay Hành Trình" + đăng nhập theo mẫu + lời nhắc cài PWA | 1 | Bản sắc; cài PWA = mở nhanh, offline chắc | Thấp; máy đã cài PWA đổi tên chậm (Android) hoặc phải cài lại (iOS) — §3.1 |
| — | ~~Bản đồ thu gọn phía trên danh sách (mobile)~~ — **không làm**, giữ công tắc Lịch trình ↔ Bản đồ | 3 | | Nuốt cuộn dọc, tốn pin/GPU; chỉ thử nghiệm riêng nếu có thời gian test máy thật |
| ✅ P3 (UI-3) | Đặt chỗ dạng cuống vé, hành lý dính đáy | 3 | Đưa mã cho nhân viên nhanh | Thấp |
| P3 | Dark mode | Nền | Ít cần khi đi ban ngày | Làm sau khi có token |

---

## 9. Chia đợt plan / code — Giai đoạn 6 (4 đợt)

Gộp còn **4 đợt** để đỡ mở lại ngữ cảnh và chạy `npm run check` cho từng thay đổi nhỏ; trong mỗi đợt vẫn commit nhỏ theo từng việc (WORKFLOW 3.2).

**Điều kiện chung mỗi đợt:** một nhánh + một PR; `npm run check` và `npm audit --audit-level=high` xanh; ảnh chụp trước/sau (mobile 360×800 + desktop) trong mô tả PR; không thêm gói; đo lại precache; mô tả PR đủ 3 phần (chứng cứ · quyết định · tồn đọng).

### 9.1. Quy ước nhánh, tiêu đề PR, tag (theo `scripts/release-tag.sh`)

Các đợt UI là **Giai đoạn 6 — Nâng cấp giao diện (enhance)** trong ROADMAP (polish toàn diện sau UI-4 là GĐ 7 — `v0.7`; AI, Mở rộng, OCR ở GĐ 9):

| Việc | Quy ước |
| :--- | :--- |
| Thứ tự | Bắt đầu **sau khi PR `phase-5` đã merge** (code UI dựng trên code GĐ 5) |
| Nhánh | tạo từ `main` mới nhất: `phase-6-ui1` … `phase-6-ui4` |
| Commit trong nhánh | `phase-6: …` cho code, `docs: …` cho tài liệu (không `Co-Authored-By` / `Generated with`) |
| **Tiêu đề PR** (= commit squash trên main) | `phase-6: UI-1 <tóm tắt>` → tag `v0.6`; UI-2, UI-3, UI-4 → `v0.6.1`, `v0.6.2`, `v0.6.3` — `release.yml` tự gắn và deploy |
| Muốn merge mà chưa deploy | thêm `[skip release]` vào tiêu đề PR, sau gắn tag tay (WORKFLOW 3.3) |

Đã chạy thử script — **tránh** các tiêu đề sau vì merge xong **không** ra bản, không deploy, không báo gì:
- `ui: …`, `phase-6.1: …` (regex chỉ nhận `phase-<số>:`), `chore: …`.
- `fix: …` thì có ra bản (vá của tag mới nhất), nhưng dành cho sửa lỗi — không dùng cho tính năng UI.

### 9.2. Bốn đợt

| Đợt | Nội dung | Nghiệm thu |
| :--- | :--- | :--- |
| ✅ **UI-1 · Nền + Shell + Cửa ngõ & Danh sách** (`v0.6`) — xong trên `phase-6-ui1`; chi tiết đã làm / dời: ROADMAP GĐ 6 | `@theme` token màu/chữ trong `index.css`; primitives `Button`, `Chip`, `EmptyState`, `Toast`, `MoneyInput` (+ `DateInput` sẵn có); `Z.bottomNav`, `Z.toast`, sửa `z-[45]` → `Z`; thanh tab đáy + FAB đặt lại + safe-area (mobile); header gọn với menu ⋯; SyncBadge bấm được + dải offline; tên "Sổ Tay Hành Trình" (title, manifest), đăng nhập (autocomplete, 429 rõ), danh sách chuyến nhóm theo pha, rỗng có 2 lối, lời nhắc cài PWA | Dùng một tay trên 360 px, không gì bị thanh tab/FAB che; chế độ máy bay hiện đúng trạng thái + số thay đổi chờ; người mới tạo hoặc nhập chuyến đầu không cần hướng dẫn; **tên PWA đúng trên một máy cài mới** (máy đã cài: chấp nhận tên cũ tới khi cập nhật/cài lại — §3.1); không còn z-index viết tay |
| ✅ **UI-2 · Hôm nay + Lịch trình & Bản đồ** (`v0.6.1`) — xong trên `phase-6-ui2` (trừ bảng desktop cố định cột ⏳ và ảnh chụp Biển Đông: nghiệm thu tay) | Thẻ "Tiếp theo", nút trong vùng ngón cái, Hoàn tác, ghi chi phí từ hoạt động, hết ngày; thanh ngày (chấm hôm nay, tự cuộn, "Trống"), tay kéo ⋮⋮ ≥ 44 px, ngày trống, dòng "N điểm trên bản đồ", danh sách điểm chưa có tọa độ. **Giữ công tắc Lịch trình ↔ Bản đồ** (không bản đồ thu gọn) | Kịch bản trước/đang/sau chuyến (ROADMAP GĐ 3); kéo thả không nhầm khi cuộn; ảnh chụp vùng Biển Đông không đổi (Hoàng Sa / Trường Sa, không ranh giới tranh chấp) |
| ✅ **UI-3 · Chi tiêu + Đặt chỗ + Hành lý** (`v0.6.2`) — xong trên `phase-6-ui3` (kèm primitives `Button`/`Chip`/`MoneyInput` dời từ UI-1; `Sheet` vẫn ⏳; nghiệm thu tay trên điện thoại còn mở) | 3 con số đầu tab + báo cáo thu gọn; form ghi chi nhanh + Hoàn tác + nhãn "từ file"; đặt chỗ dạng cuống vé (Sắp tới / Đã qua); hành lý: tiến độ dính đầu, ô thêm dính đáy, áp mẫu báo "Thêm N món, M món đã có" | Ghi 1 khoản < 10 giây; số liệu khớp GĐ 4; chép mã đặt chỗ được trên điện thoại |
| ✅ **UI-4 · Nhập lịch trình trên mobile** (`v0.6.3`) — xong trên `phase-6-ui4` (kèm primitive `Sheet`; nghiệm thu tay trên điện thoại còn mở) | Thanh 3 bước; xem trước dạng thẻ trên mobile (desktop giữ bảng); lọc nhanh Tất cả / Có cảnh báo / Bỏ chọn; tóm tắt trước khi lưu | Nhập file EXAMPLE trên điện thoại không cần cuộn ngang; số liệu nhập giống bản desktop |
| ✅ **Polish toàn diện — GĐ 7** (`v0.7`, tiêu đề PR `phase-7: …`) — nhánh `polish-ui-gd6`, một PR | Đăng nhập mobile ảnh toàn màn (#16) + đếm mật khẩu / lỗi đúng ô (#17, T3); `TimeInput` 24 giờ (#5); thứ tự tab (#10); không phóng to iOS (#11); câu chữ (#12); số ngày khi dời (#19); "Xem thêm" khi bị cắt (#20); ô tìm địa điểm ẩn sau khi chọn (#4); token brand ở Hôm nay (B4); không tràn 360–390 (B5, B9); focus hộp thoại (B7); toast trên ô Hành lý (B8); bảng desktop cố định cột (T1); trạng thái trước khi vào app (T4); nhập: B10, B13, B14, B15, B17, B18; tên khoản chi 360 px (B19) | Chrome headless 360/390/desktop (đo `scrollWidth`, focus, trống quay giờ); nghiệm thu tay + **nghiệm thu fix #23** (thanh "Có bản mới") ở lần deploy này |

Thứ tự: UI-1 là nền và đổi bố cục khung — làm trước; UI-2 là phần dùng nhiều nhất khi đi; UI-3, UI-4 đánh bóng theo tần suất dùng. UI-1 lớn nhất → trong PR tách commit theo 3 phần (nền · shell · cửa ngõ & danh sách) để review dễ.
