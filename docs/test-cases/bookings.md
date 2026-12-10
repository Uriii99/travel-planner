# Test case — Đặt chỗ (bookings)

Phạm vi: thêm/sửa/xóa đặt chỗ (vé máy bay/tàu/xe/khách sạn/khác), thẻ vé (ticket stub), copy mã đặt chỗ, nhóm Sắp tới/Đã qua, giá & hỏi ghi chi, chip "Ngoài kế hoạch", tích hợp timeline (chi tiết merge ở itinerary.md).

Quy tắc hệ thống đọc từ code (dùng làm expected):

- Validate: tên bắt buộc; bắt đầu phải là thời gian hợp lệ (date-only hoặc datetime); kết thúc (nếu có) sau bắt đầu — **so theo ngày khi một phía không có giờ** (trả phòng `2026-03-10` sau nhận phòng `2026-03-10T14:00` là CÙNG ngày, hợp lệ); giá parse được và ≤ 1e12.
- Nhóm Sắp tới/Đã qua theo giờ Việt Nam hiện tại; date-only tính hết ngày (`T23:59`) — khách sạn đang ở vẫn là "Sắp tới". Sắp tới xếp tăng dần theo start, Đã qua giảm dần; Đã qua thu gọn mặc định.
- Xóa: xóa ngay + toast Hoàn tác, gom đợt khi xóa liên tiếp (như expense).
- Booking nào có ngày (khởi hành, hoặc trả phòng nếu là khách sạn) ngoài khoảng chuyến → chip **"Ngoài kế hoạch"** trên thẻ. Chuyến bay đêm hạ cánh sau chuyến KHÔNG bị coi là ngoài (chỉ ngày khởi hành của xe/tàu/bay được xét).
- Trùng tên khi tạo mới → dialog xác nhận (chống double-tap); sửa không hỏi.

| ID | Title | Preconditions | Steps | Expected | Type | Priority | Ref | Automated |
|---|---|---|---|---|---|---|---|---|
| TC-BK-001 | Thêm đặt chỗ máy bay đầy đủ | Trip đã có | 1. "+ Thêm đặt chỗ" 2. Loại Máy bay, tên `VN245 HN–Đà Nẵng`, khởi hành `20/12/2026 08:30`, mã `XKT4VN`, giá `1tr5` 3. Thêm | Thẻ vé hiện trong Sắp tới: giờ 08:30 lớn, mã XKT4VN, giá 1.500.000đ; toast kèm hành động "Ghi chi 1.500.000đ" | Positive | P0 | BookingForm | No |
| TC-BK-002 | Thiếu tên / thiếu ngày khởi hành | — | 1. Để trống tên → Thêm 2. Nhập tên, xóa ngày → Thêm | Lỗi inline tương ứng "Nhập tên đặt chỗ." / "Chọn thời gian bắt đầu."; không tạo | Negative | P0 | validateBooking | No |
| TC-BK-003 | Kết thúc trước bắt đầu (cùng loại có giờ) | — | 1. Khởi hành `20/12 10:00`, đến nơi `20/12 09:00` | Lỗi "Kết thúc phải sau bắt đầu." | Negative | P1 | validateBooking | src/lib/time (unit) |
| TC-BK-004 | Khách sạn trả phòng date-only cùng ngày nhận — hợp lệ | — | 1. Loại Khách sạn, nhận phòng `20/12/2026T14:00`, trả phòng chỉ ngày `20/12/2026` (không giờ) | LƯU ĐƯỢC — so theo ngày là cùng ngày, không phải "trước"; quy tắc này tránh báo lỗi oan cho khách sạn day-use | Boundary | P1 | bookingEndOk comment | src/lib/time (unit) |
| TC-BK-005 | Giá sai định dạng | — | 1. Giá `abc` | Lỗi "Giá chưa hợp lệ — thử kiểu 1tr5, 850k, 1.500.000."; không lưu | Negative | P1 | validateBooking | No |
| TC-BK-006 | Giá 0 / để trống — hợp lệ (không bắt buộc) | — | 1. Để trống giá → lưu 2. Kiểm thẻ | Lưu thành công; thẻ không hiện dòng giá; toast KHÔNG có hành động "Ghi chi" | Positive | P1 | cost optional | src/features/expenses/ui3.test.tsx |
| TC-BK-007 | Copy mã đặt chỗ | Booking có mã `XKT4VN` | 1. Bấm nút copy cạnh mã | Clipboard chứa đúng `XKT4VN`; nút có phản hồi đã copy (icon tick tạm thời) | Positive | P1 | copyText | No |
| TC-BK-008 | Copy trên http (LAN) — fallback | Truy cập app qua http://ip-lan (non-secure context) | 1. Bấm copy | Vẫn copy được qua fallback execCommand — không im lặng thất bại | Positive | P1 | copyText fallback | No |
| TC-BK-009 | Nhóm Sắp tới/Đã qua theo giờ VN | Booking A kết thúc hôm qua, B ngày mai, hotel C nhận hôm qua trả ngày mai | 1. Xem tab Đặt chỗ | A trong "Đã qua" (thu gọn); B và C trong "Sắp tới" — khách sạn đang ở (đã nhận chưa trả) vẫn là sắp tới; thứ tự Sắp tới tăng dần theo ngày khởi hành | Logic | P0 | splitBookings | src/features/expenses/ui3.test.tsx |
| TC-BK-010 | Booking date-only hôm nay — vẫn Sắp tới cả ngày | Booking chỉ ngày = hôm nay, không giờ | 1. Xem nhóm lúc 22:00 | Vẫn "Sắp tới" — date-only tính hết ngày (T23:59); qua 0h mới thành Đã qua | Boundary | P1 | finishedAt | src/features/expenses/ui3.test.tsx |
| TC-BK-011 | Xóa + Hoàn tác | Có booking "Vé xe" | 1. Xóa 2. Hoàn tác trên toast | Biến mất ngay; undo khôi phục đúng thẻ trong đúng nhóm | Regression | P0 | PR #55 | src/features/bookings/ui8.test.tsx |
| TC-BK-012 | Trùng tên khi tạo — dialog hỏi | Đã có booking `VN245` | 1. Tạo booking mới cùng tên `VN245` 2. Bấm Thêm | Dialog xác nhận trùng hiện; chọn Hủy → tên bị xóa trống, focus về ô tên, KHÔNG báo đỏ lỗi ngay; chọn đồng ý → tạo | Positive | P1 | useDuplicateConfirm | No |
| TC-BK-013 | Sửa booking — không hỏi trùng, không hỏi ghi chi | Booking "VN245" đã có expense liên kết | 1. Sửa đổi giờ, giữ nguyên tên 2. Lưu | Lưu thẳng không dialog trùng; không toast "Ghi chi" lần nữa | Logic | P1 | guard skip on edit | src/features/expenses/ui3.test.tsx |
| TC-BK-014 | Booking ngoài khoảng chuyến — chip cảnh báo | Trip 07–11/12; booking xe ngày 15/12 | 1. Xem thẻ trong tab Đặt chỗ | Thẻ có chip "Ngoài kế hoạch" (amber, icon + chữ) cạnh nhãn loại; booking trong khoảng không có chip | Regression | P1 | issue #61 | src/features/itinerary/outsideRange.test.tsx |
| TC-BK-015 | Bay đêm hạ cánh sau chuyến — KHÔNG bị chip | Trip 07–11/12; bay 11/12 23:00 đến 12/12 01:00 | 1. Xem thẻ | KHÔNG có chip — xe/tàu/bay chỉ xét ngày khởi hành; khách sạn mới xét cả ngày trả | Regression | P1 | PR #60 review | src/features/itinerary/outsideRange.test.tsx |
| TC-BK-016 | Khách sạn trả phòng sau chuyến — có chip | Trip 07–11/12; hotel nhận 10/12 trả 13/12 | 1. Xem thẻ | Có chip — ngày trả của khách sạn ngoài khoảng | Logic | P1 | bookingDates hotel-only-end | src/features/itinerary/outsideRange.test.tsx |
| TC-BK-017 | Form cảnh báo vàng khi chọn ngày ngoài — vẫn lưu được | Trip 07–11/12 | 1. Tạo booking, chọn ngày 15/12 2. Quan sát ô ngày 3. Lưu | Note vàng "Ngoài khoảng kế hoạch (07/12 – 11/12) — vẫn lưu được." xuất hiện; lưu thành công; chọn lại ngày trong khoảng → note biến mất | Regression | P0 | issue #61 | src/features/itinerary/outsideRange.test.tsx |
| TC-BK-018 | Thứ tự nhóm Sắp tới — gần nhất trước | 3 booking sắp tới ngày 10, 15, 20 | 1. Xem thứ tự thẻ | 10 → 15 → 20 (tăng dần theo start); nhóm Đã qua ngược lại: mới nhất trước | Logic | P1 | splitBookings sort | src/features/expenses/ui3.test.tsx |
| TC-BK-019 | Hiển thị khách sạn trên thẻ — nhận/trả + số đêm | Hotel nhận 20/12 14:00, trả 22/12 12:00 | 1. Xem thẻ | Hiển thị "Nhận phòng 14:00 · Trả 12:00" và khoảng ngày 20/12 → 22/12 (2 đêm theo daysBetween nếu hiển thị) | Positive | P2 | TicketCard | No |
| TC-BK-020 | Đặt chỗ có địa điểm — link Google Maps | Booking có place | 1. Bấm chip địa điểm trên thẻ | Mở tab mới tới Google Maps đúng tọa độ/tên địa điểm | Positive | P2 | googleMapsUrl | src/lib/maps.test.ts |
| TC-BK-021 | Tối đa 500 đặt chỗ | Trip có 500 booking (seed) | 1. Thử thêm | Bị chặn với thông báo rõ; nút thêm disabled có title giải thích | Boundary | P2 | LIMITS.bookings=500 | src/store/caps.test.ts |
| TC-BK-022 | Mã đặt chỗ 100 ký tự (biên) | — | 1. Nhập mã 100 ký tự → lưu | Lưu được; input maxLength chặn vượt quá | Boundary | P2 | schema code max 100 | No |
| TC-BK-023 | Không giờ khởi hành — "Trong ngày" | Booking date-only | 1. Xem thẻ và dòng timeline | Thẻ hiện "—" thay giờ; timeline xếp nhóm không giờ — không crash khi thiếu giờ | Positive | P1 | timeOf | src/features/bookings/bookingTimeline.test.ts |
| TC-BK-024 | XSS trong tên/ghi chú booking | — | 1. Tên `<img src=x onerror=alert(1)>` 2. Xem thẻ + timeline + ngoài kế hoạch | Text thuần ở mọi nơi | Security | P1 | React escaping | No |
| TC-BK-025 | Undo xóa khi danh sách đã đầy — báo rõ | Trip có đúng 500 booking; vừa xóa 1 (còn 499) rồi thêm lại 1 (đủ 500) trong lúc toast còn | 1. Bấm Hoàn tác | Toast báo "Không hoàn tác được — đã đủ số đặt chỗ tối đa" — không im lặng thất bại | Boundary | P2 | caps guard | src/store/caps.test.ts |

Ghi chú thực thi: TC-BK-010 cần chỉnh giờ hệ thống hoặc chọn ngày động theo hôm nay; TC-BK-008 test trên điện thoại cùng wifi qua IP LAN.

## Bổ sung sau commit 39324651 (issues #71, #72, #73; các chỉnh sửa UI thẻ đặt chỗ)

| ID | Title | Preconditions | Steps | Expected | Type | Priority | Ref | Automated |
|---|---|---|---|---|---|---|---|---|
| TC-BK-026 | Thẻ đặt chỗ có giá, chưa ghi chi — chip xám và nút "Ghi chi" | Đặt chỗ khách sạn "Meek House" giá 1.800.000đ, chưa có khoản chi | 1. Mở tab Đặt chỗ | Hiện "1.800.000đ" + chip "Chưa ghi chi" + nút "+ Ghi chi" (viền brand-200, chữ brand-700); nút và chip cùng chiều cao chữ, vùng chạm ≥ 44px | Positive | P1 | #72 | src/features/bookings/ui8.test.tsx |
| TC-BK-027 | Bấm "Ghi chi" tạo khoản chi gắn đặt chỗ, có Hoàn tác | Như TC-BK-026 | 1. Bấm "+ Ghi chi" 2. Xem tab Chi tiêu 3. Bấm Hoàn tác trên toast | Khoản chi 1.800.000đ, ngày = ngày nhận, gắn bookingId; sau Hoàn tác thẻ về "Chưa ghi chi" | Positive | P0 | #72 | src/features/trips/duplicate72.test.tsx |
| TC-BK-028 | Thẻ đã ghi chi — chip "Đã ghi chi" mở đúng khoản chi | Như TC-BK-027 đã ghi | 1. Bấm chip "Đã ghi chi" | Chuyển sang tab Chi tiêu, khoản đó được làm nổi bật; không tạo khoản thứ hai | Logic | P1 | #72 | src/features/trips/duplicate72.test.tsx |
| TC-BK-029 | Ghi chi không được tạo khoản trùng khi bấm lần hai | Như TC-BK-026 | 1. Bấm "+ Ghi chi" 2. Quan sát nút sau khi thẻ đổi thành "Đã ghi chi" | Không còn nút "Ghi chi" để bấm lần hai; chỉ có một khoản chi | Regression | P0 | #72 | src/features/bookings/review55.test.tsx |
| TC-BK-030 | Ngày trả phòng gõ "ss" — không lưu, có thông báo định dạng | Form "Thêm đặt chỗ" → Khách sạn; Nhận phòng 14/12/2026 08:00 | 1. Gõ "ss" vào "Trả phòng — ngày" 2. Rời ô 3. Bấm "Thêm" | Dòng đỏ "Ngày dạng dd/mm/yyyy (vd 14/12/2026)"; KHÔNG lưu; ô được focus | Negative | P0 | #71 | src/features/bookings/ui7.test.tsx |
| TC-BK-031 | Ngày trả trước ngày nhận — thông báo min | Như TC-BK-030, Nhận phòng 14/12/2026 | 1. Gõ "10/12/2026" vào Trả phòng 2. Rời ô | "Ngày phải từ 14/12/2026 trở đi"; không lưu | Boundary | P0 | #71 | src/components/DateInput.test.tsx |
| TC-BK-032 | Đổi ngày nhận làm ngày trả đang lỗi thành hợp lệ — ngày trả được lưu | Trả phòng đang gõ "10/12/2026" (lỗi, vì nhận 14/12) | 1. Đổi Nhận phòng thành 08/12/2026 2. Bấm "Thêm" | Lỗi mất; ngày trả hiện 10/12/2026 và được lưu đúng (không lưu ngày cũ) | Regression | P0 | #71 review | src/components/DateInput.test.tsx |
| TC-BK-033 | Ngày trả chọn bằng bánh xe dưới ngày nhận bị từ chối, không chặn lưu im lặng | Trả phòng đã gõ "99/99" (lỗi) → rời ô | 1. Mở lịch, chọn ngày trước ngày nhận 2. Đóng lịch 3. Bấm "Thêm" | Ô quay về ngày cũ hợp lệ; lỗi được xóa; Thêm lưu được (hoặc báo lỗi hiện rõ) — không im lặng | Regression | P1 | #71 review | src/components/DateInput.test.tsx |
| TC-BK-034 | Nhập ngày liền không dấu "15012027" thành 15/01/2027 | Form đặt chỗ, ô ngày | 1. Gõ 15012027 trên bàn phím số | Ô hiện "15/01/2027", lưu được | Boundary | P1 | #58 | src/components/DateInput.test.tsx |
| TC-BK-035 | Nút lịch trên iOS mở được bộ chọn ngày | iPhone Safari, form đặt chỗ | 1. Chạm nút lịch cạnh ô ngày | Bộ chọn ngày bánh xe mở (chạm trực tiếp vào input ẩn phủ trên icon) | Positive | P1 | #57 | src/components/DateInput.test.tsx |
| TC-BK-036 | Icon nhận xe / trả xe / trả phòng khác nhau | Đặt chỗ thuê xe và khách sạn | 1. Xem dòng timeline ngày nhận xe, trả xe, trả phòng | Nhận xe = chìa khóa; trả xe = xe; trả phòng = mũi tên ngược chiều nhận phòng | Positive | P2 | — | src/features/bookings/bookingIcons.test.ts |
| TC-BK-037 | Lưới chọn loại đặt chỗ 3 cột, nhãn không xuống dòng ở 360px | Màn 360px, form Thêm đặt chỗ | 1. Quan sát 6 nút loại | 2 hàng × 3 cột đều nhau; "Xe khách", "Khách sạn", "Thuê xe" không xuống dòng | Boundary | P2 | — | src/features/bookings/ui7.test.tsx |
