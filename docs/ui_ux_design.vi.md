# Thiết kế giao diện (UI/UX)

🌐 [English](ui_ux_design.md) · **Tiếng Việt**

Tài liệu này là tham chiếu thiết kế cho giao diện Sổ Tay Chuyến Đi: nguyên tắc, token màu và chữ, thành phần, màn hình, trạng thái và quy tắc trợ năng. Tài liệu mô tả sản phẩm đúng như đang được xây dựng. Việc đã lên kế hoạch nhưng chưa làm nằm ở [mục 11](#11-việc-còn-mở). Lịch sử từng đợt làm được giữ trong [lịch sử lộ trình](roadmap-history.md).

**Cập nhật lần cuối:** 12/12/2026, theo bản phát hành `v0.9.5`.

Tài liệu liên quan: [README](../README.vi.md) · [Lộ trình](roadmap.vi.md) · [Kiến trúc](architecture.vi.md) · [Hướng dẫn phát triển](development.vi.md)

> **Comment code cũ** ghi `spec §x.y` hoặc `ROADMAP`. Đó là `docs/UI_UX_SPEC.md` và `ROADMAP.md` trước đây, đánh số mục khác tài liệu này. Đọc lại ở bản phát hành cuối còn chúng: `git show v0.9.3:docs/UI_UX_SPEC.md`, `git show v0.9.3:ROADMAP.md` (nội dung roadmap nay nằm ở [roadmap-history](roadmap-history.md)).

## Ràng buộc

Các điều dưới đây cố định, mọi thay đổi đều được kiểm tra theo:

- Chi phí vận hành bằng 0. Không dịch vụ trả phí, không font trả phí, không lưu ảnh trên máy chủ ngoài.
- Không dùng font web. Chữ dùng bộ font hệ thống.
- Không thêm thư viện giao diện. Icon chỉ dùng `lucide-react`.
- Không dùng thuộc tính `style=` phụ thuộc giá trị lúc chạy (do Content Security Policy). Màu của phần tử động như ghim bản đồ được gán qua class.
- Ưu tiên offline. Mọi thay đổi được lưu trên máy trước khi gửi đi, và dữ liệu tách theo từng người dùng.
- Múi giờ `Asia/Ho_Chi_Minh`. Tiền tệ VND.
- Bản đồ thể hiện đúng chủ quyền Việt Nam: không có đường ranh giới tranh chấp, nhãn tiếng Việt, Hoàng Sa và Trường Sa ghi là thuộc Việt Nam.

## 1. Nguyên tắc

1. **Ngón cái trước.** Trên điện thoại, thao tác chính nằm ở một phần ba dưới màn hình. Vùng chạm tối thiểu 44 × 44 px. Không có thao tác nào chỉ làm được bằng cử chỉ ẩn (vuốt, giữ lâu) mà không có nút nhìn thấy làm việc tương tự.
2. **Hôm nay trước tiên.** Khi đang đi, mở app là thấy việc tiếp theo, không phải danh sách.
3. **Trạng thái luôn thấy được.** Đã lưu, đang lưu, offline, xung đột và lỗi không bao giờ bị giấu. Dữ liệu chưa đồng bộ không bao giờ mất âm thầm.
4. **Đúng chuẩn Việt Nam.** Ngày `dd/mm/yyyy` kèm thứ ("Thứ 7"), tiền `1.500.000đ`, giờ 24 giờ `14:30`. Câu chữ tiếng Việt ngắn, tự nhiên, không dịch máy.
5. **Hoàn tác hơn xác nhận.** Thao tác có thể đảo ngược thì làm ngay và có "Hoàn tác". Chỉ hỏi xác nhận với việc không đảo ngược được (xóa chuyến đi, xóa dữ liệu trên máy).
6. **Nhẹ là tính năng.** Font hệ thống, icon Lucide, biểu đồ và minh họa vẽ bằng CSS. Mỗi bổ sung ghi rõ chi phí về kích thước gói hoặc bộ nhớ đệm.

App phục vụ ba thời điểm: lên kế hoạch ngồi bàn (sổ tay có bảng và bản đồ cạnh nhau), đi du lịch với một tay trên điện thoại, dưới nắng và mạng di động yếu (trạm điều phối), và xem lại chi tiêu sau chuyến (bản tổng kết để sao chép và chia sẻ).

## 2. Màu sắc

### 2.1 Token

Token định nghĩa một lần trong `src/index.css` bằng `@theme` của Tailwind v4. Thành phần dùng tên class (`bg-brand-400`, `text-ink`), không bao giờ dùng mã hex trực tiếp.

| Token | Giá trị | Dùng cho |
| :--- | :--- | :--- |
| `brand-400` | `#85CED1` | Nền nút chính (Aqua Splash) và ngày đang chọn. Chữ trên nền này là `brand-900` |
| `brand-500` | `#6BBEC2` | Khi rê chuột |
| `brand-700` | `#176B70` | Link và chữ thương hiệu trên nền sáng (6,23:1). `theme-color` của PWA |
| `brand-800` | `#115256` | Trạng thái nhấn, bề mặt tối (thẻ "chuyến đã kết thúc") |
| `brand-900` | `#0F3D42` | Chữ trên `brand-400` (6,65:1). Không bao giờ dùng chữ trắng trên aqua |
| `brand-50` / `brand-100` | `#EFF8F9` / `#E3F4F5` | Nền nhạt và nền chip |
| `accent-400` | `#E6B25A` | Màu "lúc này": hôm nay, hoạt động tiếp theo, "còn N ngày", dấu "Ngày đầu" |
| `accent-950` | — | Chữ trên nền accent (8,26:1) |
| `sage-500` / `sage-600` | `#059669` / `#047857` | Tiến độ hành lý, trạng thái đã đi. `sage-600` với chữ trắng (5,48:1) |
| `tomato-300` | `#FFA38A` | Dải san hô trang trí trên một số thẻ kế hoạch. Không bao giờ dùng cho lỗi |
| `paper` | `#F4F9F9` | Nền trang. Thẻ màu trắng |
| `ink` | slate-800 | Chữ chính |
| `slate-500` | `#5F6E82` | Chữ phụ. Xám nhạt nhất được dùng cho chữ hoặc icon |
| `line` | slate-200 | Đường kẻ và viền thẻ |
| `field` | `#808DA1` | Viền điều khiển (ô nhập, ô chọn, ô tick, nút bật tắt). 3,36:1 trên nền trắng, WCAG 1.4.11 |
| `done` | `#16A34A` | Đã đi, đã lưu |
| `skipped` | `#94A3B8` | Bỏ qua. Mờ, không đỏ: bỏ qua không phải lỗi |
| `warn` | amber-50 / amber-700 | Offline, cảnh báo nhập, ngân sách từ 80% |
| `danger` | red-50 / red-600 | Xung đột, lỗi, vượt ngân sách, xóa |
| `pick` | `#DC2626` | Điểm đang chọn trên bản đồ |

Màu ngày là bốn biến CSS, `--color-day-1` đến `--color-day-4`. Ngày `N` dùng màu `((N − 1) mod 4) + 1`, nên ngày 5 lặp lại màu ngày 1. Cùng bộ màu này dùng trên bản đồ, dòng thời gian và file Excel xuất ra.

### 2.2 Màu danh mục

- **Danh mục hoạt động:** Tham quan `#0EA5E9` · Ăn uống `#F97316` · Di chuyển `#8B5CF6` · Lưu trú `#10B981` · Mua sắm `#EC4899` · Khác `#64748B`. Mỗi chip dùng màu nhạt làm nền và màu đậm làm chữ.
- **Danh mục chi tiêu** (`--color-cat-*`): Ăn uống hồng đỏ `#F0617A` · Tham quan aqua `#3FC1C9` · Di chuyển cam vàng `#EBAE45` · Lưu trú xanh bạc hà `#3DBE8B` · Mua sắm và Khác xám-xanh trung tính. Mỗi danh mục có màu đậm cho chữ và icon, và màu tươi cho thanh biểu đồ.

### 2.3 Quy tắc

- Màu không bao giờ là tín hiệu duy nhất. Mọi trạng thái đều có icon hoặc chữ đi kèm (✓ đã đi, ☁̸ offline, ⚠ xung đột).
- Mỗi màn chỉ có một nút chính được tô đặc. Các hành động khác có viền hoặc chỉ là chữ.
- Đỏ chỉ dùng cho lỗi, thao tác phá hủy và vượt ngân sách.
- Độ tương phản chữ tối thiểu 4,5:1. Chữ phụ là `slate-500` hoặc đậm hơn. `slate-400` chỉ dùng cho viền và trang trí.
- Chế độ tối được hoãn. Khi làm, dùng các token ở trên, không rải class `dark:` trong thành phần.

Bảng màu tên là **Aqua Splash**: aqua cho hành động chính, cát nắng cho "lúc này", xanh cọ cho tiến độ và đã đi, trên nền giấy xanh ngọc lạnh. Hình khối phẳng. Không có gradient tối và không có kính mờ, trừ lớp kính mờ ở cảnh đăng nhập.

## 3. Chữ và bố cục

### 3.1 Phông chữ

Dùng bộ font hệ thống (`system-ui`). Không cần tải, có đủ dấu tiếng Việt trên mọi nền tảng, và hoạt động khi offline. Số cần thẳng cột (tiền, giờ, ngày) dùng `tabular-nums`. Mã đặt chỗ dùng `font-mono`.

### 3.2 Cỡ chữ

Cỡ chữ lấy từ thang 12 · 14 · 16 · 20 · 28 px.

| Vai trò | Kiểu | Ví dụ |
| :--- | :--- | :--- |
| Tiêu đề trang | `text-2xl font-bold` | "Kế hoạch của tôi" |
| Tiêu đề khối | `text-lg font-semibold` | "Ngày 1 · Thứ 7 08/08" |
| Thân | `text-base` trên điện thoại, `text-sm` trong bảng máy tính | Tên hoạt động |
| Phụ | `text-sm text-slate-500` | Địa điểm, ghi chú |
| Nhãn | `text-xs` | Chip danh mục, trạng thái |
| Con số nổi bật | `text-3xl font-bold tabular-nums` | Giờ hoạt động tiếp theo, tổng đã chi |

Không có chữ nào nhỏ hơn 12 px. Ô nhập trên điện thoại dùng 16 px, để iOS không tự phóng to khi lấy tiêu điểm.

### 3.3 Khoảng cách, bo góc, bóng, chuyển động

- Khoảng cách theo lưới 4 px. Lề hai bên 16 px. Các thẻ cách nhau 8 px, bên trong thẻ đệm 12 px.
- Bo góc: hộp thoại và thẻ 16 px; nút và ô nhập 12 px; chip và nhãn bo tròn hết.
- Bóng chỉ cho thành phần nổi: nút thêm nhanh, hộp thoại, banner và toast. Thẻ dùng viền, không dùng bóng.
- Chuyển động tối đa 150 ms và chỉ để báo một thay đổi. Thời lượng: nhanh 120 ms, cơ bản 200 ms, thoát 140 ms, đường cong `ease-brand`. Người dùng bật "giảm chuyển động" thì tắt hiệu ứng, trừ vòng quay đang chạy, là dấu hiệu duy nhất cho thấy app đang làm việc.
- Mọi thành phần dính đáy đều có `safe-area-inset-bottom`.

## 4. Thành phần

| Thành phần | Nơi dùng | Ghi chú |
| :--- | :--- | :--- |
| `Button` | Mọi nơi | Biến thể chính, phụ, ghost, nguy hiểm. Trạng thái đang chạy hiện vòng quay, giữ nguyên độ rộng, đặt `aria-busy` và bỏ qua lần bấm thứ hai. Mặc định `type="button"` |
| `Chip` | Danh mục, trạng thái, bộ lọc | Màu nhạt của token màu. Luôn có chữ. Chip lọc dùng `aria-pressed` |
| `EmptyState` | Danh sách rỗng | Icon, một câu, một hoặc hai nút. Xem mục 7 |
| `Toast` | Sau thao tác | Một cái mỗi lúc, `role="status"`, tự ẩn sau 5 giây. Có thể kèm một nút "Hoàn tác"; các nút trong toast cao ít nhất 44 px. Ở màn chuyến đi toast nằm trên thanh chuyển tab và nút `+`; ở các màn khác nằm sát đáy. Khi thanh cập nhật đang hiện, toast nâng lên trên thanh đó (cả trên máy tính). Lớp: `Z.toast` |
| `UpdateBar` | Có bản mới, hoặc máy chủ từ chối bản đang chạy | Thanh ở đáy: "Có bản mới." kèm "Để sau" và "Tải lại", hoặc thanh vàng "Cần cập nhật để đồng bộ" kèm "Cập nhật" (dữ liệu vẫn giữ trên máy, chưa gửi đi). Ở màn chuyến đi thanh chừa lề phải để không che nút `+`. Kiểm tra bản mới mỗi 30 phút và khi app quay lại (tối đa mỗi 5 phút); lần kiểm tra không tới được máy chủ được thử lại một lần sau 15 giây. Lớp: `Z.updatePrompt` |
| `Sheet` | Lựa chọn và sửa trên điện thoại | Hộp thoại neo đáy có tay cầm. Kéo tay cầm quá 80 px để đóng; nút đóng luôn có sẵn |
| `Dialog` | Form và xác nhận | `<dialog>` gốc, giữ tiêu điểm, trả tiêu điểm khi đóng, luôn có nhãn |
| `DateInput` | Mọi ô ngày | Luôn `dd/mm/yyyy` kèm thứ |
| `TimeInput` | Mọi ô giờ | 24 giờ. Gõ có mặt nạ `HH:MM` (`1830` thành `18:30`). Giá trị sai bị chặn ngay. Nút đồng hồ mở hai cột cuộn (giờ 0–23, phút 0–59) |
| `MoneyInput` | Mọi ô tiền | Nhận `50k`, `1tr5`, `2m`, `1.500.000`. Hiện số đã đọc ngay dưới ô. Giới hạn 10¹² |
| `SpeedDial` | Màn chuyến đi, điện thoại và máy tính | Một nút `+` tròn trên thanh dưới với các thao tác thêm: Hoạt động, Chi tiêu, Đặt chỗ, Hành lý. Ẩn khi có xung đột đồng bộ cần xử lý |
| `SyncStatus` | Header | Bấm được. Hiện Đã lưu, Đang lưu, Chờ gửi, Offline, Xung đột hoặc Lỗi; mở bảng với thời điểm đồng bộ thành công gần nhất và nút "Đồng bộ ngay" |
| `OfflineBar` | Dưới header | Hiện khi offline: "Đang offline — mọi thay đổi vẫn được lưu trên máy này và tự gửi khi có mạng" |
| `TripHeaderActions` | Header chuyến | Từ `lg`: nút "Nhập" và "Xuất Excel" có chữ, cao 40 px. Dưới `lg`: một nút menu 40 px (`ArrowDownUp`) mở menu "Nhập lịch trình" và "Xuất Excel" (mỗi mục 48 px) |
| `AccountMenu` | Avatar trên header | Thoát, thoát trên các thiết bị khác, xóa dữ liệu trên máy |
| `ImportSteps` | Hộp thoại nhập | Ba bước: Nguồn, Cột, Xem trước. Bước đã qua là nút. Dán văn bản và file Word bỏ qua bước Cột |

Lớp của menu, banner và hộp thoại chỉ lấy từ `src/lib/z.ts`.

## 5. Bố cục và điều hướng

### 5.1 Khung

- **Header** (56 px, `Z.header`): ở danh sách chuyến là icon sổ tay, tên và `SyncStatus`. Trong một chuyến là nút quay lại, tên chuyến kèm ngày (một dòng, cắt gọn), các nút nhập và xuất, `SyncStatus`, avatar tài khoản.
- **Máy tính (từ `lg`):** năm tab nằm dưới header. Trong lịch trình có hai cột: dòng thời gian và bản đồ.
- **Điện thoại (dưới `lg`):** năm tab là thanh cố định dưới cùng với icon 22 px và nhãn 11 px. Tab đang chọn dùng `brand-700` trên `brand-50`. Nội dung có đệm dưới đủ để thẻ cuối không bị che.

### 5.2 Thứ tự tab

Lịch trình · Hôm nay · Đặt chỗ · Chi tiêu · Chuẩn bị. Lập kế hoạch đứng đầu vì nó là nền của chuyến đi. Chuyến đang diễn ra vẫn mở vào **Hôm nay**.

### 5.3 Danh sách chuyến

- Header có tên, `SyncStatus` và avatar. Hai thao tác "Nhập" và "Tạo".
- Chuyến được nhóm theo giai đoạn: **Đang đi** (chuyến hiện tại, nổi bật, có ngày hiện tại, giờ hoạt động tiếp theo, số đã chi và nút "Xem lịch hôm nay"), **Sắp tới** (đếm ngược theo ngày, tiến độ hành lý, số hoạt động), **Đã qua** (thu gọn, có tổng chi).
- Mỗi thẻ có một menu ⋯ cho các thao tác ít dùng: đổi tên hoặc đổi ngày, nhân bản (có bước xác nhận nếu ngày hoặc đặt chỗ thay đổi), xuất JSON, xóa.
- Trạng thái rỗng đưa ra hai lối đi ngang nhau: tạo chuyến, hoặc nhập từ bảng tính.
- Gợi ý cài app ở đầu trang, ẩn khi đã cài.

### 5.4 Hôm nay

- Dải đầu có số ngày trên tổng số ngày, thứ, số hoạt động đã đi và số tiền đã chi hôm nay.
- **Thẻ hoạt động tiếp theo:** nhãn trạng thái (Đang diễn ra, Tiếp theo, Trong ngày, Chưa đánh dấu), giờ bằng con số lớn kèm số phút còn lại, tên, địa điểm, ghi chú tối đa hai dòng.
- Các nút ở đáy thẻ, một hàng, theo thứ tự: **Chỉ đường** (viền, mở ứng dụng bản đồ ngoài), **Đã đi** (nút chính, `sage-600`), **Bỏ qua** (ghost). Mỗi nút cao ít nhất 48 px và không bao giờ xuống dòng.
- Đã đi hoặc bỏ qua hiện toast kèm "Hoàn tác".
- Phần còn lại trong ngày là danh sách theo giờ, mục đã xong thu gọn.
- Khi hết việc trong ngày, một dòng báo và nêu hoạt động đầu tiên của ngày mai.

### 5.5 Lịch trình

- **Tab ngày:** thứ và số hoạt động. Hôm nay có chấm; ngày đang chọn tô `brand-400`. Hàng tab tự cuộn tới ngày đang chọn. Ngày trống ghi "Trống".
- **Thẻ (điện thoại và máy tính bảng):** tay kéo 44 px, giờ, danh mục, tên, địa điểm trên một dòng, chi phí, ghi chú tối đa một dòng với "Xem thêm" chỉ hiện khi ghi chú bị cắt. Nút "Chi phí" mở form chi tiêu đã điền sẵn hoạt động.
- **Bảng (máy tính):** cột có độ rộng cố định, cột tên rộng nhất. Chữ dài xuống dòng. Bảng cuộn trong khung của nó dưới 56 rem, thay vì cả trang cuộn.
- **Bản đồ:** marker đánh số theo thứ tự của ngày đang chọn, đường nối các điểm, tự khớp khung nhìn. Chọn thẻ thì marker tương ứng được làm nổi bật, và ngược lại. Trên điện thoại, một nút chuyển giữa danh sách và bản đồ. Một dòng phía trên danh sách tóm tắt bản đồ ("3/4 điểm trên bản đồ · 1 chưa có tọa độ · Xem bản đồ").
- Hoạt động chưa có tọa độ được liệt kê dưới bản đồ, có nút "Mở link" và "Tìm tọa độ".
- **Nút lộ trình:** "Lộ trình cả ngày" tạo một liên kết chỉ đường gồm các điểm của ngày theo thứ tự (bỏ qua hoạt động đã bỏ). Ngày dài chia thành "Lộ trình: Chặng 1, Chặng 2…", mỗi chặng nối tiếp chặng trước.
- **Ngày trống:** "Chưa có hoạt động trong ngày này", kèm "Thêm hoạt động" và "Nhập vào ngày này".
- Kéo thả để đổi thứ tự trong ngày và chuyển sang ngày khác. Chỉ tay kéo mới bắt đầu được thao tác kéo.

### 5.6 Đặt chỗ

- Hai nhóm: **Sắp tới** và **Đã qua** (theo giờ kết thúc, hoặc giờ bắt đầu nếu không có kết thúc; khách sạn đang ở vẫn là Sắp tới).
- Mỗi đặt chỗ là một cuống vé: loại và tên, giờ đi bằng con số lớn kèm giờ đến, đường xé nét đứt. Khách sạn và thuê xe hiện giờ nhận và trả cùng số đêm hoặc ngày.
- Mã đặt chỗ đặt trong `font-mono`, chọn được, có nút "Chép" 44 px. Sau khi chép, nút chuyển xanh một lúc và có thông báo đọc được. Nếu không chép được, màn hình hướng dẫn cách chọn mã bằng tay.
- Khách sạn và thuê xe chia tiền theo ngày (xem mục 6.2).

### 5.7 Chi tiêu

- **Thẻ tổng quan** (trắng, viền mảnh): nhãn chữ hoa "ĐÃ CHI / NGÂN SÁCH", số đã chi là con số nổi bật, "Còn lại" ngay dưới (đổi sang đỏ và "Đã vượt X" khi vượt), và một thanh chia theo danh mục kèm chú thích.
- Thêm khoản chi: nút "+ Chi tiêu" của nút thêm nhanh, hoặc nút viền đứt "Ghi chi tiêu" sau danh sách. Ô số tiền đứng đầu và được lấy tiêu điểm khi form mở; Enter để lưu; danh mục là hàng nút icon cao 56 px; nút lưu ở đáy sheet. Toast có "Hoàn tác".
- **Báo cáo** thu gọn mặc định và mở bằng "Xem báo cáo" (`aria-expanded`). Gồm bản tóm tắt dạng chữ để chia sẻ, xuất CSV, ba nhóm (mục 6.3), chi theo danh mục cả chuyến và theo từng ngày, theo hình thức thanh toán, và năm khoản chi lớn nhất.
- Bộ lọc là ba hàng chip (danh mục, hình thức thanh toán, ngày), bấm lại chip đang chọn để bỏ lọc.

### 5.8 Hành lý

- Tiến độ "8 / 20 đã chuẩn bị" kèm thanh, dính đầu khi cuộn.
- Món đã chuẩn bị chuyển xuống cuối nhóm, mờ và có gạch ngang.
- Ô thêm món dính đáy màn hình trên điện thoại; bấm Enter để thêm và ô vẫn giữ tiêu điểm.
- "Áp dụng mẫu" báo kết quả: "Đã thêm 6 món, 14 món đã có sẵn". Áp mẫu chỉ thêm món còn thiếu và không bao giờ xóa món nào.

### 5.9 Nhập lịch trình

- Các bước: **Nguồn** (dán, file, bảng tính, Word, văn bản), **Cột** (chỉ với bảng: ánh xạ cột và chọn trang tính), **Xem trước**.
- Xem trước trên điện thoại là danh sách thẻ; trên máy tính là bảng. Mỗi dòng sửa được, bỏ chọn được. Bộ lọc: Tất cả, Có cảnh báo, Bỏ chọn.
- Chân hộp thoại luôn có tóm tắt trước khi lưu, ví dụ "Nhập 30 hoạt động vào 3 ngày · 27 khoản chi 10.713.362đ · 5 điểm có tọa độ", tính bằng cách chạy thử chính quá trình nhập trên cùng dữ liệu.
- Chọn nơi nhập: chuyến mới, hoặc gộp vào chuyến có sẵn theo ngày.
- Kết quả có thể hoàn tác.

## 6. Tiền và ngày

### 6.1 Định dạng

- Tiền: `1.500.000đ`. Ô nhập nhận cách viết tắt (mục 4). Số 0 hiện là `0đ`.
- Ngày: `dd/mm`, kèm năm khi khác năm hiện tại. Thứ: "Thứ 2" đến "Thứ 7", "Chủ nhật".
- Giờ: 24 giờ, `14:30`. Đặt chỗ kết thúc sang ngày hôm sau hiện ngày: `đến 16/01 05:30`.

### 6.2 Chia chi phí

- Khách sạn chia theo số đêm.
- Thuê xe có giờ nhận và giờ trả được tính theo khối 24 giờ, làm tròn lên, tối thiểu một. Không có giờ thì dùng số ngày lịch, tính cả ngày nhận và ngày trả.
- Vé máy bay, xe khách, tàu và đặt chỗ khác không chia.
- Phần dư vào ngày cuối. Tối đa 60 ngày.
- Form hiện cách chia dưới ô giá, ví dụ "Chia 3 ngày (15/01–17/01) · 130k mỗi ngày".

### 6.3 Nhóm chi tiêu

Mỗi khoản chi thuộc đúng một nhóm, xét theo thứ tự:

1. **Cố định**: tạo từ đặt chỗ, hoặc được tick là cố định.
2. **Ngoài kế hoạch**: không cố định, và ngày của khoản nằm trước ngày đi hoặc sau ngày về.
3. **Phát sinh**: các khoản còn lại.

Ba tổng luôn cộng lại bằng tổng đã chi.

### 6.4 Số liệu ngân sách

Tùy giai đoạn của chuyến, tổng quan hiện tối đa ba số:

- *Phát sinh mỗi ngày* (đang đi): tổng phần phát sinh đã chia của các khoản có ngày trước hôm nay, chia cho số ngày đã kết thúc. Hôm nay không bao giờ được tính, nên số không nhảy trong ngày.
- *Mỗi ngày còn được tiêu* (đang đi, có ngân sách): (ngân sách − tổng đã chi) chia cho số ngày còn lại, tính cả hôm nay. Còn một ngày thì hiện "Hôm nay còn được tiêu"; vượt thì hiện "Đã vượt X" bằng chữ đỏ, không bao giờ hiện số âm.
- *So với ngân sách* (sau chuyến): trung bình mỗi ngày so với (ngân sách − cố định − ngoài kế hoạch) chia cho số ngày, cho biết chuyến rẻ hơn hay đắt hơn.

Nút "(i)" giải thích các nhóm và các số của giai đoạn hiện tại.

Số liệu dùng đúng giá trị thật. Chỉ con số ước tính mới có dấu "~".

## 7. Trạng thái

| Tình huống | Mẫu | Ví dụ câu chữ |
| :--- | :--- | :--- |
| Trống lần đầu | Icon, một câu, một nút chính | "Chưa có đặt chỗ nào · [+ Thêm vé hoặc khách sạn]" |
| Trống do bộ lọc | Một câu và "Xóa lọc" | "Không có khoản chi nào khớp bộ lọc · [Xóa lọc]" |
| Lỗi mạng với tính năng cần mạng | Thông báo tại chỗ, có "Thử lại"; phần còn lại vẫn dùng được | "Không tìm được địa điểm (mất mạng?) · [Thử lại]" |
| Offline | Thanh `warn` và nhãn; tính năng cần mạng bị tắt kèm lý do | Nút "Lưu mẫu" tắt: "Cần mạng để lưu mẫu" |
| Xung đột đồng bộ | Banner `danger` với hai lựa chọn rõ | "Giữ bản của tôi" / "Dùng bản server" |
| Kiểm tra dữ liệu | Dưới ô, tiếng Việt, kèm cách sửa | "Giờ kết thúc phải sau giờ bắt đầu" |
| Mở app khi không có mạng và không có dữ liệu trên máy | Màn lỗi máy chủ với "Thử lại"; nếu có tài khoản trên máy thì thêm "Mở dữ liệu trên máy" | — |
| Đang tải lần đầu | Thẻ xám giữ chỗ với `aria-busy` | — |
| Phiên hết hạn khi đang dùng | Về màn đăng nhập; thay đổi chưa đồng bộ vẫn được giữ; màn đăng nhập báo sẽ gửi sau khi đăng nhập lại | — |

Câu chữ: ngắn, chủ động, nói người dùng làm được gì. Lỗi không đổ lỗi cho người dùng và luôn có lối ra: "Không lưu được lên máy chủ. Thay đổi vẫn nằm trên máy này và sẽ gửi khi có mạng."

## 8. Đăng nhập và tài khoản

- Màn đăng nhập là một cảnh toàn màn vẽ hoàn toàn bằng CSS (bàn làm việc, sổ, bút chì, bản đồ, ghi chú). App không có ảnh nền.
- Tiêu đề "Sổ Tay Chuyến Đi", câu mô tả "Lên kế hoạch, ghi lại đặt chỗ và theo dõi chi tiêu cho mỗi chuyến đi."
- Ba chip tính năng: "Lịch trình theo ngày", "Chi tiêu & tổng kết", "Dùng offline · nhập từ Excel, Sheets".
- Trên điện thoại, thẻ form ở giữa, nhãn "Bảo mật & Offline" nằm nửa chìm ở mép dưới thẻ, các chip ở dưới. Trên máy tính, form nằm bên phải.
- Hai tab "Đăng nhập" và "Tạo tài khoản". "Quên mật khẩu?" nằm cùng hàng với ô "Ghi nhớ trên máy này". Màn đặt lại mật khẩu yêu cầu mã khôi phục do người quản lý app giữ.
- Bộ đếm mật khẩu dưới ô: "7/12" tăng thành "12/12 ✓". Quy tắc duy nhất là ít nhất 12 ký tự. Kiểm tra khi bấm nút, thông báo hiện dưới đúng ô sai.
- Tên đăng nhập phân biệt chữ hoa thường và không thể khác nhau chỉ ở chữ hoa thường.
- Lỗi: một câu chung khi sai thông tin; "Thử quá nhiều lần — tạm khóa khoảng 15 phút" khi bị giới hạn truy cập.
- Ô tên đăng nhập: `autocapitalize="none"`, `autocomplete="username"`. Mật khẩu: `current-password` hoặc `new-password`.
- Menu tài khoản: tên đăng nhập, rồi **Góp ý / Báo lỗi** (issue #99), một đường kẻ, nhóm thoát, một đường kẻ, "Xóa tài khoản…", "Cài lên màn hình chính", và dòng phiên bản nằm ngoài menu.
- Hộp thoại "Góp ý / Báo lỗi": chọn loại "Báo lỗi" (mặc định) / "Góp ý"; ô "Mô tả" có nhãn luôn hiện và bộ đếm `n/2000`; "Kèm thông tin kỹ thuật" tick sẵn, có "Xem sẽ gửi gì" liệt kê từng dòng, kể cả các dòng lỗi gần đây; không đọc dữ liệu chuyến đi. Đang gửi thì "Hủy" / Esc / bấm nền chờ gửi xong. Offline thì nút "Gửi" bị tắt kèm lý do và bản nháp được giữ trên máy. Gửi xong → toast "Đã gửi, cảm ơn bạn!".
- Màn lỗi toàn app: "Tải lại" vẫn là nút chính; người đã đăng nhập có thêm nút phụ "Báo lỗi này", mở cùng hộp thoại với lỗi đã kèm sẵn và mô tả không bắt buộc. Gửi xong, màn hình báo "Đã gửi báo cáo, cảm ơn bạn!".

## 9. Trợ năng

- Mọi nút chỉ có icon đều có `aria-label` tiếng Việt và `title`.
- Tiêu điểm luôn thấy được (viền 2 px `brand-700` khi `focus-visible`).
- Hộp thoại có nhãn, giữ tiêu điểm và trả tiêu điểm khi đóng.
- Toast và thông báo trạng thái dùng `role="status"`.
- Vùng chạm tối thiểu 44 px. Chip và thẻ có vùng chạm tối thiểu 40 px và được đệm đến 44 px.
- Độ tương phản chữ tối thiểu 4,5:1; viền điều khiển tối thiểu 3:1.
- Không bao giờ tắt chức năng phóng to bằng hai ngón tay.
- Chuyển động tôn trọng tùy chọn giảm chuyển động.
- Màu của trạng thái luôn có icon hoặc chữ đi kèm.

## 10. Thang z-index

Mọi lớp nổi lấy giá trị từ `src/lib/z.ts`. Không bao giờ gõ số trực tiếp trong thành phần.

```
mapControl 2 < mapPopup 3 (chỉ trong bản đồ)
cardMenu 20 = activityMenu 20 < dockedBar 30 < conflictBanner 40 < versionStamp 50
< stickyBar 900 = bottomNav 900 < header 1000 < fabScrim 1050 < fab 1100
< updatePrompt 1150 < accountMenu 1200 = toast 1200 < modal 1300
```

- Các banner xung đột và banner dữ liệu không hợp lệ dùng chung một chồng ở `conflictBanner` (`SyncBadge`).
- Thanh thêm món dính đáy nằm dưới banner xung đột, nên các nút xử lý xung đột luôn bấm được.

## 11. Việc còn mở

| Việc | Trạng thái | Ghi chú |
| :--- | :--- | :--- |
| Kiểm tra trực quan bảng máy tính có cột cố định | Cần kiểm tra | Đã làm trong code, cần chụp ảnh trên máy tính thật |
| Chế độ tối | Hoãn | Làm một lần qua token, không làm từng thành phần |
| Đọc chữ từ ảnh | Dự kiến (giai đoạn 12) | Cần bộ OCR chạy trong trình duyệt; bộ nhập chưa đọc ảnh |
| Bản đồ thu gọn phía trên danh sách trên điện thoại | Không làm | Bị loại: canvas bản đồ nuốt cuộn dọc và tốn pin |
| Câu chữ: các từ "chuyến đi" vẫn xuất hiện ở nhiều nơi | Còn mở | Cần quyết định câu chữ trước khi đổi đồng loạt |
| Tên PWA đã cài trên máy | Phụ thuộc thiết bị | Android đổi tên sau khi service worker mới chạy; iOS cần cài lại từ Safari |

## 12. Khi thay đổi tài liệu này

- Cập nhật mục liên quan trong cùng pull request với thay đổi code. Ghi bản phát hành trong tiêu đề mục khi hành vi đổi.
- Giữ hai bản Anh và Việt đồng bộ. Bản tiếng Việt là chuẩn cho câu chữ.
- Quyết định lịch sử của từng giai đoạn đưa vào [lịch sử lộ trình](roadmap-history.md), không để ở đây.
